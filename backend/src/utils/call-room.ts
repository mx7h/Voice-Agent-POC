import { randomUUID } from "crypto";

/**
 * Every call gets its own LiveKit room. LiveKit sends an agent only when a room
 * is created, so calling again within seconds of hanging up would otherwise
 * join the old, still open room and nobody would answer.
 */
export const createCallRoomName = (sessionId: string) => `${sessionId}_${randomUUID().slice(0, 8)}`;
