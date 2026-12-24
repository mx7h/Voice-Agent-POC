import { createDish, createRestaurant, createSession } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Types } from "mongoose";

import { Call } from "../src/models/call.model.js";
import { analyticsService, callService, cartService, orderService } from "../src/services/index.js";

const restaurant = await createRestaurant();
const restaurantId = String(restaurant._id);
const dish = await createDish(restaurantId, { name: "Soup" });

const secondsAgo = (seconds: number) => new Date(Date.now() - seconds * 1000);

/** A call record as it looks after the server has made it and the agent has joined. */
const createCall = async (details: object = {}) => {
  const call = await Call.create({
    room: `room-${new Types.ObjectId()}`,
    sessionId: "session",
    userId: new Types.ObjectId(),
    restaurantId,
    status: "active",
    startedAt: secondsAgo(60),
    isOpen: true,
    ...details,
  });

  return String(call._id);
};

/** Ends a call that has lasted exactly this long, however slow the set-up of the test is. */
const endAfter = async (callId: string, seconds: number, reason: "customer_left" | "error") => {
  await Call.updateOne({ _id: callId }, { startedAt: secondsAgo(seconds) });
  await callService.end(callId, reason);
};

// One call that ended with an order, one that failed, one still running, and two nobody answered.
const sessionId = await createSession(restaurantId);
const ordered = await createCall({ sessionId, issuedAt: secondsAgo(300) });
await cartService.addToCart(sessionId, String(dish._id), 1);
const order = await orderService.placeOrder(sessionId, { callId: ordered });

await callService.recordTurn(ordered, "user", "one soup please");
await callService.recordTurn(ordered, "assistant", "Added.");
await callService.recordToolCall(ordered, { toolName: "addToCart", latencyMs: 100, success: true });
await callService.recordToolCall(ordered, {
  toolName: "placeOrder",
  latencyMs: 300,
  success: true,
});
await callService.recordCartUpdate(ordered);
await callService.recordTokenUsage(ordered, { promptTokens: 10, completionTokens: 5 });
await callService.recordOrder(ordered, String(order._id));
await endAfter(ordered, 60, "customer_left");

const failed = await createCall({ issuedAt: secondsAgo(200) });
await callService.recordError(failed, "stt_error: no connection");
await endAfter(failed, 20, "error");

const running = await createCall({ issuedAt: secondsAgo(100) });
const unanswered = await createCall({ status: "abandoned", startedAt: undefined });
const forgotten = await createCall({
  status: "issued",
  startedAt: undefined,
  issuedAt: secondsAgo(200),
});

describe("the figures of all calls", () => {
  it("counts the calls that an agent took", async () => {
    const summary = await analyticsService.getSummary();

    assert.deepEqual(
      [summary.totalCalls, summary.completedCalls, summary.failedCalls, summary.activeCalls],
      [3, 1, 1, 1],
    );
    assert.equal(summary.ordersPlaced, 1);
  });

  it("adds up turns, tools, cart changes and tokens", async () => {
    const summary = await analyticsService.getSummary();

    assert.deepEqual(
      [summary.totalTurns, summary.totalToolCalls, summary.totalCartUpdates],
      [2, 2, 1],
    );
    assert.deepEqual(
      [summary.totalPromptTokens, summary.totalCompletionTokens, summary.totalTokens],
      [10, 5, 15],
    );
  });

  it("averages the length of ended calls and the duration of tool calls", async () => {
    const summary = await analyticsService.getSummary();

    // 60 and 20 seconds; the running call does not count.
    assert.equal(summary.averageDurationSeconds, 40);
    assert.equal(summary.averageLatency, 200);
  });

  it("gives up calls that nobody joined", async () => {
    await analyticsService.getSummary();

    assert.equal((await Call.findById(forgotten).lean())?.status, "abandoned");
  });
});

describe("the list of calls", () => {
  it("has the calls that an agent took, newest first, without their transcripts", async () => {
    const calls = await analyticsService.getAllAnalytics();

    assert.deepEqual(
      calls.map(({ _id }) => String(_id)),
      [running, failed, ordered],
    );
    assert.ok(!calls.some(({ _id }) => String(_id) === unanswered));
    assert.ok(calls.every((call) => !("timelineEvents" in call)));
  });

  it("shows for each call what happened and what was ordered", async () => {
    const calls = await analyticsService.getAllAnalytics();
    const call = calls.find(({ _id }) => String(_id) === ordered);

    assert.ok(call);
    assert.deepEqual(
      [call.status, call.sessionId, call.orderPlaced, call.durationSeconds],
      ["completed", sessionId, true, 60],
    );
    assert.deepEqual(
      [call.totalTurns, call.userTurns, call.assistantTurns, call.totalTokens],
      [2, 1, 1, 15],
    );
    assert.deepEqual([call.toolCalls, call.cartUpdates, call.averageLatency], [2, 1, 200]);
    assert.ok(call.callStartedAt && call.callEndedAt);

    const orderShown = call.orderId as unknown as object;

    assert.ok("total" in orderShown && orderShown.total === order.total);
    assert.ok(!("items" in orderShown));
  });

  it("shows the errors of a call", async () => {
    const calls = await analyticsService.getAllAnalytics();
    const call = calls.find(({ _id }) => String(_id) === failed);

    assert.deepEqual(
      call?.errors.map(({ message }) => message),
      ["stt_error: no connection"],
    );
  });
});

describe("one call", () => {
  it("comes with its conversation and tools, in order", async () => {
    const call = await analyticsService.getAnalytics(ordered);

    assert.deepEqual(
      call.timelineEvents.map(({ type, text, toolName }) => [type, text ?? toolName]),
      [
        ["transcript", "one soup please"],
        ["transcript", "Added."],
        ["tool", "addToCart"],
        ["tool", "placeOrder"],
      ],
    );
  });

  it("is not found when there is no such call", async () => {
    for (const id of [String(new Types.ObjectId()), "session", unanswered]) {
      await assert.rejects(analyticsService.getAnalytics(id), { statusCode: 404 });
    }
  });
});
