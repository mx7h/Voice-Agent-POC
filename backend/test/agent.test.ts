import { createRestaurant, createSession } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { afterEach, describe, it, mock } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

import { initializeLogger, llm, voice } from "@livekit/agents";
import { DisconnectReason, RoomEvent } from "@livekit/rtc-node";
import { Types } from "mongoose";

import agent from "../src/agent/livekit.agent.js";
import { redisClient } from "../src/config/redis.js";
import { Call } from "../src/models/call.model.js";
import { createCallRoomName } from "../src/utils/call-room.js";

// The test database is connected, and Redis has no server to connect to.
mock.method(redisClient, "connect", async () => redisClient);

const { _id: restaurantId } = await createRestaurant();

/** The record the server writes when it hands out a token. Each is for another account. */
const issueCall = async () => {
  const sessionId = await createSession(restaurantId);
  const room = createCallRoomName(sessionId);

  await Call.create({ room, sessionId, restaurantId, userId: new Types.ObjectId(), isOpen: true });

  return room;
};

// The worker sets this up before it takes a call.
initializeLogger({ pretty: false, level: "silent" });

type Start = (options: { record?: boolean }) => Promise<void>;

/** Stands in for the voice session, which would need the speech and language services. */
const voiceSession = (start: Start) => mock.method(voice.AgentSession.prototype, "start", start);

/** Not `mock.restoreAll`: the stand-in for Redis above has to stay. */
const restore = (method: keyof voice.AgentSession) =>
  (voice.AgentSession.prototype[method] as { mock?: { restore: () => void } }).mock?.restore();

class SessionStarted extends Error {}

/** A room with a caller in it, as the agent's job sees it. */
const jobIn = (roomName: string) => {
  const room = Object.assign(new EventEmitter(), { name: roomName });
  const shutdownCallbacks: (() => Promise<void>)[] = [];
  const deleteRoom = mock.fn(async () => {});

  const ctx = {
    connect: async () => {},
    room,
    deleteRoom,
    addShutdownCallback: (callback: () => Promise<void>) => shutdownCallbacks.push(callback),
    waitForParticipant: async () => ({ identity: "caller" }),
  };

  return { ctx, room, deleteRoom, shutdownCallbacks };
};

/** Sends the agent into a room, until it starts to talk or refuses the call. */
const answerCall = async (roomName: string) => {
  const { ctx, deleteRoom } = jobIn(roomName);
  voiceSession(async () => {
    throw new SessionStarted();
  });

  const isServed = await agent.entry(ctx as never).then(
    () => false,
    (error: unknown) => {
      if (error instanceof SessionStarted) return true;
      throw error;
    },
  );
  restore("start");

  return { isServed, isRoomDeleted: deleteRoom.mock.callCount() === 1 };
};

const callOf = (room: string) => Call.findOne({ room }).lean().orFail();

const endOf = async (room: string) => {
  const { status, endReason, isOpen } = await callOf(room);

  return [status, endReason, isOpen];
};

/** Runs the agent for a caller who leaves while it is still getting ready. */
const leaveWhileStarting = async (disconnectReason?: DisconnectReason) => {
  const roomName = await issueCall();
  const { ctx, room } = jobIn(roomName);

  voiceSession(async () => {
    room.emit(RoomEvent.ParticipantDisconnected, { identity: "caller", disconnectReason });
    await sleep(100);
    throw new SessionStarted();
  });
  await assert.rejects(agent.entry(ctx as never), SessionStarted);

  return endOf(roomName);
};

afterEach(() => {
  restore("start");
  restore("generateReply");
  restore("say");
});

describe("the agent in a room", () => {
  it("serves the caller the token was made for, and marks the call as running", async () => {
    const room = await issueCall();

    assert.deepEqual(await answerCall(room), { isServed: true, isRoomDeleted: false });
    assert.ok((await callOf(room)).startedAt);
  });

  it("closes the room when its token is used for another call", async () => {
    const room = await issueCall();

    await answerCall(room);
    assert.deepEqual(await answerCall(room), { isServed: false, isRoomDeleted: true });
  });

  it("closes a room that nobody was given a token for", async () => {
    const room = createCallRoomName(await createSession(restaurantId));

    assert.deepEqual(await answerCall(room), { isServed: false, isRoomDeleted: true });
  });

  it("leaves the token unused when the caller never arrives", async () => {
    const roomName = await issueCall();
    const { ctx } = jobIn(roomName);
    ctx.waitForParticipant = async () => {
      throw new Error("Room disconnected while waiting for participant");
    };

    await assert.rejects(agent.entry(ctx as never), /waiting for participant/);
    assert.equal((await callOf(roomName)).status, "issued");
  });

  it("has LiveKit record nothing: what was said is kept here, for 90 days only", async () => {
    const start = voiceSession(async () => {
      throw new SessionStarted();
    });

    await assert.rejects(agent.entry(jobIn(await issueCall()).ctx as never), SessionStarted);

    assert.equal(start.mock.calls[0].arguments[0].record, false);
  });

  it("has other language models ready for when one is over its limit", async () => {
    const start = voiceSession(async () => {
      throw new SessionStarted();
    });

    await assert.rejects(agent.entry(jobIn(await issueCall()).ctx as never), SessionStarted);

    const agentSession = start.mock.calls[0].this as voice.AgentSession;

    assert.ok(agentSession.llm instanceof llm.FallbackAdapter);
  });

  it("notes a call that it could not take as failed, so that the account can call again", async () => {
    const room = await issueCall();

    await answerCall(room);

    assert.deepEqual(await endOf(room), ["failed", "error", undefined]);
  });

  it("closes the call as soon as the caller hangs up, also before it is ready", async () => {
    assert.deepEqual(await leaveWhileStarting(DisconnectReason.CLIENT_INITIATED), [
      "completed",
      "customer_left",
      undefined,
    ]);
  });

  it("keeps the call open when the caller only loses the connection", async () => {
    // Still running until the voice session gives up, here with an error.
    assert.deepEqual(await leaveWhileStarting(), ["failed", "error", undefined]);
  });

  // The model's chat template refuses a request in which the customer has not said anything.
  it("greets the caller without asking the language model", async () => {
    const { ctx, shutdownCallbacks } = jobIn(await issueCall());
    voiceSession(async () => {});
    const say = mock.method(voice.AgentSession.prototype, "say", () => ({}));
    const reply = mock.method(voice.AgentSession.prototype, "generateReply", () => ({}));

    await agent.entry(ctx as never);
    for (const callback of shutdownCallbacks) await callback();

    assert.equal(reply.mock.callCount(), 0);
    assert.equal(say.mock.callCount(), 1);
    assert.match(String(say.mock.calls[0].arguments[0]), /^Welcome to Test Diner\./);
  });

  it("closes the call when its job ends", async () => {
    const roomName = await issueCall();
    const { ctx, shutdownCallbacks } = jobIn(roomName);

    voiceSession(async () => {});
    mock.method(voice.AgentSession.prototype, "say", () => ({}));
    await agent.entry(ctx as never);

    assert.equal((await callOf(roomName)).status, "active");

    for (const callback of shutdownCallbacks) await callback();

    assert.deepEqual(await endOf(roomName), ["completed", "customer_left", undefined]);
  });
});
