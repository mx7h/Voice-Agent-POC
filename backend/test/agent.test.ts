import { createRestaurant, createSession } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";

import agent from "../src/agent/livekit.agent.js";
import { redisClient } from "../src/config/redis.js";
import { createCallRoomName } from "../src/utils/call-room.js";

// The test database is connected, and Redis has no server to connect to.
mock.method(redisClient, "connect", async () => redisClient);

const { _id: restaurantId } = await createRestaurant();

class CallerIsServed extends Error {}

/** Sends the agent into a room, until it turns to the caller or refuses the call. */
const answerCall = async (roomName: string) => {
  const deleteRoom = mock.fn(async () => {});

  const isServed = await agent
    .entry({
      connect: async () => {},
      room: { name: roomName },
      deleteRoom,
      waitForParticipant: async () => {
        throw new CallerIsServed();
      },
    } as never)
    .then(
      () => false,
      (error: unknown) => {
        if (error instanceof CallerIsServed) return true;
        throw error;
      },
    );

  return { isServed, isRoomDeleted: deleteRoom.mock.callCount() === 1 };
};

describe("the agent in a room", () => {
  it("serves the first caller", async () => {
    const roomName = createCallRoomName(await createSession(restaurantId));

    assert.deepEqual(await answerCall(roomName), { isServed: true, isRoomDeleted: false });
  });

  it("closes the room when its token is used for another call", async () => {
    const roomName = createCallRoomName(await createSession(restaurantId));

    await answerCall(roomName);
    assert.deepEqual(await answerCall(roomName), { isServed: false, isRoomDeleted: true });
  });

  it("serves a new call of the same session", async () => {
    const sessionId = await createSession(restaurantId);

    await answerCall(createCallRoomName(sessionId));
    assert.equal((await answerCall(createCallRoomName(sessionId))).isServed, true);
  });
});
