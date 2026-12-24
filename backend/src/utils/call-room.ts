import { randomUUID } from "crypto";

import { redisClient } from "../config/redis.js";

const SEPARATOR = "_";

const DAY_SECONDS = 24 * 60 * 60;

/**
 * Every call gets its own LiveKit room. LiveKit sends an agent only when a room
 * is created, so calling again within seconds of hanging up would otherwise
 * join the old, still open room and nobody would answer.
 */
export const createCallRoomName = (sessionId: string) =>
  `${sessionId}${SEPARATOR}${randomUUID().slice(0, 8)}`;

export const sessionIdFromRoomName = (roomName: string) => roomName.split(SEPARATOR)[0];

/**
 * True for the first call in a room. A token opens its room for 15 minutes, so
 * after hanging up it could start one new call after another, past every limit.
 */
export const isFirstCallInRoom = async (roomName: string) =>
  (await redisClient.set(`call-room:${roomName}`, "1", { NX: true, EX: DAY_SECONDS })) !== null;
