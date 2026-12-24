import { Browser, signUp, statusesOf } from "./support/browser.js";
import { createRestaurant, createSession } from "./support/fixtures.js";
import { clearLimits, redisStore } from "./support/redis.js";

import assert from "node:assert/strict";
import { beforeEach, describe, it, mock } from "node:test";

import { Types } from "mongoose";

import { CallEvent } from "../src/models/call-event.model.js";
import { Call } from "../src/models/call.model.js";
import { callService, sessionService } from "../src/services/index.js";

const MINUTE_MS = 60_000;

const restaurant = await createRestaurant();
const restaurantId = String(restaurant._id);

beforeEach(clearLimits);

/** A new account with a session at the restaurant, ready to call. */
let count = 0;
const newCaller = async () => {
  const browser = await signUp(`caller-${++count}@example.com`);
  const userId = (await browser.user()).id as string;
  const sessionId = await createSession(restaurantId);
  const ask = (body: object = { sessionId }) => browser.post("/calls", body);

  return { browser, userId, sessionId, ask };
};

const callOf = (room: string) => Call.findOne({ room }).lean().orFail();

/** A call that the agent is in. */
const answeredCall = async () => {
  const caller = await newCaller();
  const { room } = (await caller.ask()).data;
  const call = await callService.activate(room);

  return { ...caller, room: room as string, callId: String(call?._id) };
};

const eventsOf = (callId: string) =>
  CallEvent.find({ callId }).sort({ createdAt: 1, _id: 1 }).lean();

describe("asking for a call", () => {
  it("needs a login", async () => {
    const { status, message } = await new Browser().post("/calls", {
      sessionId: await createSession(restaurantId),
    });

    assert.deepEqual([status, message], [401, "Sign in to order by voice"]);
  });

  it("is refused for a session that is not there, or belongs to somebody else", async () => {
    const owner = await newCaller();
    const stranger = await newCaller();

    await owner.ask();

    assert.equal((await stranger.ask({ sessionId: owner.sessionId })).status, 404);
    assert.equal((await stranger.ask({ sessionId: "made-up" })).status, 404);
  });

  it("takes the session and nothing else", async () => {
    const { ask, sessionId } = await newCaller();
    const answers = await Promise.all([
      ask({}),
      ask({ sessionId: 7 }),
      ask({ sessionId, room: "my-own-room" }),
    ]);

    assert.deepEqual(statusesOf(answers), [400, 400, 400]);
  });

  it("answers with a token, keeps a record and gives the session to the account", async () => {
    const { ask, sessionId, userId } = await newCaller();
    const { status, data } = await ask();
    const call = await callOf(data.room);

    assert.equal(status, 200);
    assert.ok(data.token && data.url);
    assert.deepEqual(
      [call.status, call.sessionId, String(call.userId), String(call.restaurantId)],
      ["issued", sessionId, userId, restaurantId],
    );
    assert.equal((await sessionService.getSession(sessionId)).userId, userId);
  });
});

describe("one call at a time", () => {
  it("refuses a second call while one is in progress, without counting it", async () => {
    const { ask, userId } = await answeredCall();
    const { status, message } = await ask();

    assert.deepEqual([status, message], [409, "You already have a call in progress"]);
    assert.equal(redisStore.get(`rate:call:${userId}`)?.value, "1");
  });

  it("allows the next one once that has ended", async () => {
    const { ask, callId } = await answeredCall();

    await callService.end(callId, "customer_left");

    assert.equal((await ask()).status, 200);
  });

  it("is not blocked by a call that never connected, and ends its token", async () => {
    const { ask } = await newCaller();
    const first = (await ask()).data.room;
    const second = await ask();

    assert.equal(second.status, 200);
    assert.equal(await callService.activate(first), null);
    assert.equal((await callOf(first)).status, "abandoned");
    assert.ok(await callService.activate(second.data.room));
  });

  it("is not blocked for good by a call that crashed", async () => {
    const { ask, room, callId } = await answeredCall();
    const startedAgo = (minutes: number) =>
      Call.updateOne({ _id: callId }, { startedAt: new Date(Date.now() - minutes * MINUTE_MS) });

    await startedAgo(11.5);
    assert.equal((await ask()).status, 409);

    await startedAgo(12.5);
    assert.equal((await ask()).status, 200);
    assert.deepEqual(
      [(await callOf(room)).status, (await callOf(room)).endReason],
      ["failed", "error"],
    );
  });

  it("holds when two calls are asked for at the same moment", { timeout: 20_000 }, async () => {
    const { ask, userId } = await newCaller();
    // Both have passed every check before either makes its record.
    const create = Call.create.bind(Call) as (call: object) => Promise<unknown>;
    let arrived = 0;
    let release = () => {};
    const both = new Promise<void>((resolve) => (release = resolve));
    const together = mock.method(Call, "create", async (call: object) => {
      if (++arrived === 2) release();
      await both;
      return create(call);
    });

    const answers = await Promise.all([ask(), ask()]);
    together.mock.restore();

    assert.deepEqual(statusesOf(answers).sort(), [200, 409]);
    assert.equal(await Call.countDocuments({ userId, isOpen: true }), 1);
  });
});

describe("the agent joining", () => {
  it("answers each token once, also when asked twice at the same moment", async () => {
    const { ask } = await newCaller();
    const { room } = (await ask()).data;
    const joined = await Promise.all([callService.activate(room), callService.activate(room)]);

    assert.equal(joined.filter(Boolean).length, 1);
    assert.equal(await callService.activate(room), null);
    assert.ok((await callOf(room)).startedAt);
  });

  it("does not answer a call that was asked for long ago", async () => {
    const { ask } = await newCaller();
    const { room } = (await ask()).data;

    await Call.updateOne({ room }, { issuedAt: new Date(Date.now() - 3 * MINUTE_MS) });

    assert.equal(await callService.activate(room), null);
  });

  it("does not answer a room that was never asked for", async () => {
    assert.equal(await callService.activate("made-up_12345678"), null);
  });
});

describe("what is kept of a call", () => {
  it("counts the turns and keeps what was said", async () => {
    const { callId, room } = await answeredCall();

    await callService.recordTurn(callId, "assistant", "Hello, what would you like?");
    await callService.recordTurn(callId, "user", "  Two masala dosas  ");
    await callService.recordTurn(callId, "user", "   ");

    const call = await callOf(room);
    const lines = (await eventsOf(callId)).map(({ role, text }) => [role, text]);

    assert.deepEqual([call.userTurns, call.assistantTurns], [1, 1]);
    assert.deepEqual(lines, [
      ["assistant", "Hello, what would you like?"],
      ["user", "Two masala dosas"],
    ]);
  });

  it("never stores a phone number, however it is said", async () => {
    const { callId } = await answeredCall();
    const said = [
      "my number is +91 99988-87776 ok",
      "it is nine nine nine, eight eight eight, seven seven seven six",
      "double nine nine eight eight eight seven seven six",
      "two dosas for 220 rupees, order 45",
    ];

    for (const text of said) await callService.recordTurn(callId, "user", text);
    await callService.recordError(callId, "could not dial 9998887776");

    assert.deepEqual(
      (await eventsOf(callId)).map(({ text }) => text),
      [
        "my number is [number removed] ok",
        "it is [number removed]",
        "[number removed]",
        "two dosas for 220 rupees, order 45",
        "could not dial [number removed]",
      ],
    );
  });

  it("counts tools, cart changes and tokens, and links the order", async () => {
    const { callId, room } = await answeredCall();
    const orderId = String(new Types.ObjectId());

    await callService.recordToolCall(callId, {
      toolName: "listMenu",
      latencyMs: 30,
      success: true,
    });
    await callService.recordToolCall(callId, {
      toolName: "addToCart",
      latencyMs: 90,
      success: false,
    });
    await callService.recordCartUpdate(callId);
    await callService.recordTokenUsage(callId, { promptTokens: 100, completionTokens: 20 });
    // LiveKit reports the total so far, not the difference.
    await callService.recordTokenUsage(callId, { promptTokens: 250, completionTokens: 45 });
    await callService.recordOrder(callId, orderId);

    const call = await callOf(room);

    assert.deepEqual([call.toolCalls, call.toolFailures, call.toolLatencyMs], [2, 1, 120]);
    assert.deepEqual([call.cartUpdates, call.promptTokens, call.completionTokens], [1, 250, 45]);
    assert.equal(String(call.orderId), orderId);
    assert.deepEqual(
      (await eventsOf(callId)).map(({ type, toolName, success }) => [type, toolName, success]),
      [
        ["tool", "listMenu", true],
        ["tool", "addToCart", false],
      ],
    );
  });

  it("notes how and when a call ended, once", async () => {
    const { callId, room } = await answeredCall();

    await Call.updateOne({ _id: callId }, { startedAt: new Date(Date.now() - 65_000) });
    await callService.end(callId, "time_limit");
    await callService.end(callId, "error");

    const call = await callOf(room);

    assert.deepEqual(
      [call.status, call.endReason, call.durationSeconds],
      ["completed", "time_limit", 65],
    );
    assert.ok(call.endedAt);
  });

  it("marks a call that ended with an error as failed", async () => {
    const { callId, room } = await answeredCall();

    await callService.end(callId, "error");

    assert.equal((await callOf(room)).status, "failed");
  });

  it("deletes what was said after 90 days", async () => {
    const indexes = await CallEvent.collection.indexes();
    const expiry = indexes.find(({ expireAfterSeconds }) => expireAfterSeconds !== undefined);

    assert.deepEqual([expiry?.key, expiry?.expireAfterSeconds], [{ createdAt: 1 }, 90 * 86_400]);
  });

  it("never fails the call when the database does", async () => {
    const { callId } = await answeredCall();
    const broken = mock.method(CallEvent, "create", () => {
      throw new Error("database down");
    });

    await callService.recordTurn(callId, "user", "hello");
    broken.mock.restore();

    assert.equal(broken.mock.callCount(), 1);
  });
});
