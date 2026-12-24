import { randomUUID } from "crypto";
import { StatusCodes } from "http-status-codes";
import { AccessToken } from "livekit-server-sdk";

import { CallEvent } from "../models/call-event.model.js";
import { Call, type EndReason } from "../models/call.model.js";
import { ApiError } from "../utils/api-error.js";
import { createCallRoomName } from "../utils/call-room.js";
import { removePhoneNumbers } from "../utils/redact.js";
import { HOUR, MINUTE, useLimit } from "../utils/request-limit.js";

import { restaurantService, sessionService } from "./index.js";

const TOKEN_TTL = "15m";
const MINUTE_MS = 60 * 1000;

/** Calls cost speech and LLM credit for as long as they are open. */
export const MAX_CALL_MS = (Number(process.env.MAX_CALL_MINUTES) || 10) * MINUTE_MS;

/** A token that nobody has joined with by then is given up. */
const JOIN_WITHIN_MS = 2 * MINUTE_MS;

/** The agent ends a call at its limit, so one still open well after that has crashed. */
const CRASHED_AFTER_MS = MAX_CALL_MS + 2 * MINUTE_MS;

const MAX_TEXT_CHARS = 2000;

const CALLS_PER_ACCOUNT = { name: "call", limit: 10, windowSeconds: 10 * MINUTE };

/** Keeps one person from using up everybody's calls, also with several accounts. */
const CALLS_PER_ADDRESS = { name: "call-hour", limit: 20, windowSeconds: HOUR };

/** All visitors together, so the bill stays bounded even if somebody rotates addresses. */
const ALL_CALLS = {
  name: "call-total",
  limit: Number(process.env.MAX_CALLS_PER_HOUR) || 100,
  windowSeconds: HOUR,
};

const callInProgress = () =>
  new ApiError(StatusCodes.CONFLICT, "You already have a call in progress");

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

const cleanText = (text: string) => removePhoneNumbers(text.trim()).slice(0, MAX_TEXT_CHARS);

/** What is kept about a call must never break the call, so a failed write is only logged. */
const keep = async (label: string, callId: string, write: () => PromiseLike<unknown>) => {
  try {
    await write();
  } catch (error) {
    console.warn(`[CALL ${label} ERROR]`, { callId, error });
  }
};

export interface CallRequest {
  sessionId: string;
  userId: string;
  /** Where the request came from, for the limit per visitor. */
  address: string;
}

export class CallService {
  /**
   * Token for a new voice call of an existing ordering session. The checks run in this order, and
   * only a request that passes all of them counts towards the limits:
   * - the session exists and belongs to this account, or to nobody yet,
   * - its restaurant is open,
   * - the account has no other call in progress.
   *
   * Every token gets its own room and identity, so a second client can never take over a call.
   */
  async start({ sessionId, userId, address }: CallRequest) {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!apiKey || !apiSecret) {
      throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "LiveKit is not configured");
    }

    await sessionService.joinAccount(sessionId, userId);

    const { restaurantId } = await sessionService.getSession(sessionId);
    await restaurantService.requireOpenRestaurant(restaurantId);
    await this.requireNoActiveCall(userId);

    await useLimit(CALLS_PER_ACCOUNT, userId);
    await useLimit(CALLS_PER_ADDRESS, address);
    await useLimit(ALL_CALLS, "all");

    const room = createCallRoomName(sessionId);

    await this.issue({ room, sessionId, userId, restaurantId });

    const token = new AccessToken(apiKey, apiSecret, {
      identity: `caller-${randomUUID()}`,
      ttl: TOKEN_TTL,
    });

    token.addGrant({
      roomJoin: true,
      room,
      canPublish: true,
      canPublishData: true,
      canSubscribe: true,
    });

    return { token: await token.toJwt(), url: process.env.LIVEKIT_URL, room };
  }

  /**
   * The agent's side of a token: the call it was issued for, once. A token opens its room for 15
   * minutes, so without this one token could start call after call, past every limit.
   */
  activate(room: string) {
    const now = Date.now();

    return Call.findOneAndUpdate(
      { room, status: "issued", issuedAt: { $gt: new Date(now - JOIN_WITHIN_MS) } },
      { $set: { status: "active", startedAt: new Date(now) } },
      { returnDocument: "after" },
    ).lean();
  }

  /** Only the first end of a call counts: several things can notice that it is over. */
  async end(callId: string, endReason: EndReason) {
    await keep("END", callId, async () => {
      const call = await Call.findOne({ _id: callId, status: "active" }, { startedAt: 1 }).lean();

      if (!call?.startedAt) return;

      const endedAt = new Date();

      await Call.updateOne(
        { _id: callId, status: "active" },
        {
          $set: {
            status: endReason === "error" ? "failed" : "completed",
            endReason,
            endedAt,
            durationSeconds: Math.round((endedAt.getTime() - call.startedAt.getTime()) / 1000),
          },
          $unset: { isOpen: 1 },
        },
      );
    });
  }

  /** Closes calls that can no longer be running, so that they block nobody. */
  async expireStale(owner: { userId?: string } = {}) {
    const now = Date.now();

    await Call.updateMany(
      { ...owner, status: "issued", issuedAt: { $lte: new Date(now - JOIN_WITHIN_MS) } },
      { $set: { status: "abandoned" }, $unset: { isOpen: 1 } },
    );
    await Call.updateMany(
      { ...owner, status: "active", startedAt: { $lte: new Date(now - CRASHED_AFTER_MS) } },
      { $set: { status: "failed", endReason: "error" }, $unset: { isOpen: 1 } },
    );
  }

  /** A line of the conversation. */
  async recordTurn(callId: string, role: "user" | "assistant", text: string) {
    const clean = cleanText(text);

    if (!clean) return;

    const counter = role === "user" ? "userTurns" : "assistantTurns";

    await keep("TURN", callId, () =>
      Promise.all([
        CallEvent.create({ callId, type: "transcript", role, text: clean }),
        Call.updateOne({ _id: callId }, { $inc: { [counter]: 1 } }),
      ]),
    );
  }

  async recordToolCall(
    callId: string,
    { toolName, latencyMs, success }: { toolName: string; latencyMs: number; success: boolean },
  ) {
    await keep("TOOL", callId, () =>
      Promise.all([
        CallEvent.create({ callId, type: "tool", toolName, latencyMs, success }),
        Call.updateOne(
          { _id: callId },
          { $inc: { toolCalls: 1, toolFailures: success ? 0 : 1, toolLatencyMs: latencyMs } },
        ),
      ]),
    );
  }

  async recordCartUpdate(callId: string) {
    await keep("CART", callId, () => Call.updateOne({ _id: callId }, { $inc: { cartUpdates: 1 } }));
  }

  async recordOrder(callId: string, orderId: string) {
    await keep("ORDER", callId, () => Call.updateOne({ _id: callId }, { $set: { orderId } }));
  }

  /** LiveKit reports the totals of the call so far, so the highest ones count. */
  async recordTokenUsage(
    callId: string,
    { promptTokens, completionTokens }: { promptTokens: number; completionTokens: number },
  ) {
    await keep("TOKENS", callId, () =>
      Call.updateOne({ _id: callId }, { $max: { promptTokens, completionTokens } }),
    );
  }

  async recordError(callId: string, message: string) {
    await keep("ERROR", callId, () =>
      CallEvent.create({ callId, type: "error", text: cleanText(message), success: false }),
    );
  }

  private async requireNoActiveCall(userId: string) {
    await this.expireStale({ userId });

    if (await Call.exists({ userId, status: "active" })) throw callInProgress();
  }

  /** The new call replaces one that nobody has joined, whose token stops working with this. */
  private async issue(call: {
    room: string;
    sessionId: string;
    userId: string;
    restaurantId: string;
  }) {
    await Call.updateMany(
      { userId: call.userId, status: "issued" },
      { $set: { status: "abandoned" }, $unset: { isOpen: 1 } },
    );

    try {
      await Call.create({ ...call, isOpen: true });
    } catch (error) {
      // Another request of this account got there first.
      if (isDuplicateKey(error)) throw callInProgress();
      throw error;
    }
  }
}
