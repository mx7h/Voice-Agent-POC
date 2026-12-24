import { StatusCodes } from "http-status-codes";
import type { InferSchemaType, Types } from "mongoose";

import { CallEvent } from "../models/call-event.model.js";
import { Call, type CallStatus } from "../models/call.model.js";
import { ApiError } from "../utils/api-error.js";
import { isObjectIdString } from "../utils/object-id.js";

import { callService } from "./index.js";

const CALL_LIST_LIMIT = 100;

/** Calls that an agent took. The other records are tokens that nobody used. */
const ANSWERED_STATUSES: CallStatus[] = ["active", "completed", "failed"];
const ANSWERED = { status: { $in: ANSWERED_STATUSES } };

/** Order fields shown next to a call in the dashboard. */
const ORDER_FIELDS = "total orderStatus orderNumber";

type CallRecord = InferSchemaType<typeof Call.schema> & { _id: Types.ObjectId };

const average = (total: number, count: number) => (count > 0 ? Math.round(total / count) : 0);

const countWith = (status: string) => ({ $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] } });

const errorsOf = (events: { type: string; text?: string | null; createdAt: Date }[]) =>
  events
    .filter(({ type }) => type === "error")
    .map(({ text, createdAt }) => ({ message: text, createdAt }));

/** A call in the shape the dashboard shows. */
const toCard = (call: CallRecord, errors: ReturnType<typeof errorsOf>) => ({
  _id: call._id,
  sessionId: call.sessionId,
  restaurantId: call.restaurantId,
  orderId: call.orderId,
  orderPlaced: Boolean(call.orderId),
  status: call.status,
  createdAt: call.issuedAt,
  callStartedAt: call.startedAt,
  callEndedAt: call.endedAt,
  durationSeconds: call.durationSeconds,
  totalTurns: call.userTurns + call.assistantTurns,
  userTurns: call.userTurns,
  assistantTurns: call.assistantTurns,
  totalTokens: call.promptTokens + call.completionTokens,
  promptTokens: call.promptTokens,
  completionTokens: call.completionTokens,
  toolCalls: call.toolCalls,
  cartUpdates: call.cartUpdates,
  averageLatency: average(call.toolLatencyMs, call.toolCalls),
  errors,
});

/** What the dashboard reads about voice calls. The calls themselves are written by `CallService`. */
export class AnalyticsService {
  /** One call with its conversation and tools. */
  async getAnalytics(callId: string) {
    const call = isObjectIdString(callId)
      ? await Call.findOne({ _id: callId, ...ANSWERED })
          .populate("orderId", ORDER_FIELDS)
          .lean()
      : null;

    if (!call) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Analytics not found");
    }

    const events = await CallEvent.find({ callId })
      .select("-callId")
      .sort({ createdAt: 1, _id: 1 })
      .lean();

    return { ...toCard(call, errorsOf(events)), timelineEvents: events };
  }

  /** Latest calls without their conversations (fetch a single call for those). */
  async getAllAnalytics() {
    await callService.expireStale();

    const calls = await Call.find(ANSWERED)
      .sort({ issuedAt: -1 })
      .limit(CALL_LIST_LIMIT)
      .populate("orderId", ORDER_FIELDS)
      .lean();

    const errors = await CallEvent.find({
      callId: { $in: calls.map(({ _id }) => _id) },
      type: "error",
    })
      .sort({ createdAt: 1 })
      .lean();

    return calls.map((call) =>
      toCard(call, errorsOf(errors.filter(({ callId }) => callId.equals(call._id)))),
    );
  }

  async getSummary() {
    await callService.expireStale();

    const turns = { $add: ["$userTurns", "$assistantTurns"] };
    const tokens = { $add: ["$promptTokens", "$completionTokens"] };

    const [summary] = await Call.aggregate([
      { $match: ANSWERED },
      {
        $group: {
          _id: null,

          totalCalls: { $sum: 1 },
          activeCalls: countWith("active"),
          completedCalls: countWith("completed"),
          failedCalls: countWith("failed"),
          ordersPlaced: { $sum: { $cond: [{ $ifNull: ["$orderId", false] }, 1, 0] } },

          totalTurns: { $sum: turns },
          totalToolCalls: { $sum: "$toolCalls" },
          totalCartUpdates: { $sum: "$cartUpdates" },

          totalPromptTokens: { $sum: "$promptTokens" },
          totalCompletionTokens: { $sum: "$completionTokens" },
          totalTokens: { $sum: tokens },

          averageTurns: { $avg: turns },
          // A call that is still running, or that crashed, has no length.
          averageDurationSeconds: {
            $avg: { $cond: [{ $ifNull: ["$endedAt", false] }, "$durationSeconds", null] },
          },
          toolLatencyMs: { $sum: "$toolLatencyMs" },
        },
      },
      { $project: { _id: 0 } },
    ]);

    const { toolLatencyMs = 0, ...figures } = summary ?? {};

    return {
      totalCalls: 0,
      activeCalls: 0,
      completedCalls: 0,
      failedCalls: 0,
      ordersPlaced: 0,
      totalTurns: 0,
      totalToolCalls: 0,
      totalCartUpdates: 0,
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalTokens: 0,
      averageTurns: 0,
      ...figures,
      averageDurationSeconds: figures.averageDurationSeconds ?? 0,
      averageLatency: average(toolLatencyMs, figures.totalToolCalls ?? 0),
    };
  }
}
