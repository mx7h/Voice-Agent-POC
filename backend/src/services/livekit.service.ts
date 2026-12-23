import { randomUUID } from "crypto";
import { StatusCodes } from "http-status-codes";
import { AccessToken } from "livekit-server-sdk";

import { sessionService } from "./index.js";

import { ApiError } from "../utils/api-error.js";

const TOKEN_TTL = "15m";

export class LiveKitService {
  /**
   * Token to join the voice room of an existing ordering session.
   *
   * - The session must exist: random room names cannot be used to start agent
   *   jobs (which cost STT / LLM / TTS credit).
   * - Every token gets its own identity, so a second client can never kick the
   *   first one out of the call by reusing its identity.
   */
  async createToken(sessionId: string) {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!apiKey || !apiSecret) {
      throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "LiveKit is not configured");
    }

    await sessionService.getSession(sessionId);

    const token = new AccessToken(apiKey, apiSecret, {
      identity: `caller-${randomUUID()}`,
      ttl: TOKEN_TTL,
    });

    token.addGrant({
      roomJoin: true,
      room: sessionId,
      canPublish: true,
      canPublishData: true,
      canSubscribe: true,
    });

    return {
      token: await token.toJwt(),
      url: process.env.LIVEKIT_URL,
      room: sessionId,
    };
  }
}

export const liveKitService = new LiveKitService();
