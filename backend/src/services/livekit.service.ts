import { randomUUID } from "crypto";
import { StatusCodes } from "http-status-codes";
import { AccessToken } from "livekit-server-sdk";

import { restaurantService, sessionService } from "./index.js";

import { ApiError } from "../utils/api-error.js";
import { createCallRoomName } from "../utils/call-room.js";
import { HOUR, useLimit } from "../utils/request-limit.js";

const TOKEN_TTL = "15m";

/** All visitors together, so the bill stays bounded even if somebody rotates addresses. */
const ALL_CALLS = {
  name: "call-total",
  limit: Number(process.env.MAX_CALLS_PER_HOUR) || 100,
  windowSeconds: HOUR,
};

export class LiveKitService {
  /**
   * Token for a new voice call of an existing ordering session.
   *
   * - The session must exist: random room names cannot be used to start agent
   *   jobs (which cost STT / LLM / TTS credit).
   * - The restaurant must be open: the agent could not place an order otherwise.
   * - Only requests that pass these checks count towards the hourly total, so
   *   invalid ones cannot use up the calls of real customers.
   * - Every token gets its own identity, so a second client can never kick the
   *   first one out of the call by reusing its identity.
   */
  async createToken(sessionId: string) {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!apiKey || !apiSecret) {
      throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "LiveKit is not configured");
    }

    const { restaurantId } = await sessionService.getSession(sessionId);
    await restaurantService.requireOpenRestaurant(restaurantId);
    await useLimit(ALL_CALLS, "all");

    const room = createCallRoomName(sessionId);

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

    return {
      token: await token.toJwt(),
      url: process.env.LIVEKIT_URL,
      room,
    };
  }
}

export const liveKitService = new LiveKitService();
