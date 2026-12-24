import { createDish, createRestaurant, createSession } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

import { Analytics } from "../src/models/analytics.model.js";
import { analyticsService, cartService, orderService } from "../src/services/index.js";

const restaurant = await createRestaurant();
const restaurantId = String(restaurant._id);

describe("a call", async () => {
  const sessionId = "one-call";

  await analyticsService.startSession(sessionId);
  await analyticsService.recordToolCall(sessionId, "listMenu", 0, true);
  await analyticsService.recordToolCall(sessionId, "addToCart", 100, true);
  await analyticsService.recordToolCall(sessionId, "placeOrder", 200, false);
  await analyticsService.recordTurn(sessionId, "user", "hello there");
  await analyticsService.recordTurn(sessionId, "assistant");
  await analyticsService.recordCartUpdate(sessionId);
  await analyticsService.recordTokenUsage(sessionId, { promptTokens: 10, completionTokens: 5 });
  await analyticsService.recordError(sessionId, "boom");
  await sleep(1100);
  await analyticsService.endSession(sessionId, "completed");

  const call = await analyticsService.getAnalytics(sessionId);

  it("counts tools, turns, tokens and cart changes", () => {
    assert.equal(call.toolCalls, 3);
    assert.deepEqual([call.totalTurns, call.userTurns, call.assistantTurns], [2, 1, 1]);
    assert.deepEqual([call.promptTokens, call.totalTokens], [10, 15]);
    assert.equal(call.cartUpdates, 1);
  });

  it("leaves tools without a duration out of the average", () => {
    assert.equal(call.averageLatency, 150);
  });

  it("keeps what happened in order", () => {
    const types = call.timelineEvents.map(({ type }) => type);

    assert.equal(types.length, 5);
    assert.equal(types[3], "transcript");
  });

  it("has a duration", () => {
    assert.ok(call.durationSeconds >= 1 && call.callEndedAt);
  });

  it("does not exist for an unknown session", async () => {
    await assert.rejects(analyticsService.getAnalytics("missing"), { statusCode: 404 });
  });
});

describe("the list and summary of calls", async () => {
  const dish = await createDish(restaurantId, { name: "Soup" });
  const sessionId = await createSession(restaurantId);

  await analyticsService.startSession(sessionId, restaurantId);
  await cartService.addToCart(sessionId, String(dish._id), 1);
  const { _id: orderId, total } = await orderService.placeOrder(sessionId);
  await analyticsService.recordOrderPlaced(sessionId, String(orderId));

  it("lists calls without their transcripts", async () => {
    const calls = await analyticsService.getAllAnalytics();

    assert.ok(calls.length > 0);
    assert.ok(calls.every((call) => !("timelineEvents" in call)));
  });

  it("shows the order of a call, without its dishes", async () => {
    const calls = await analyticsService.getAllAnalytics();
    const order = calls.find((call) => call.sessionId === sessionId)?.orderId as unknown as object;

    assert.ok("total" in order && order.total === total);
    assert.ok(!("items" in order));
  });

  it("sums up all calls", async () => {
    const summary = await analyticsService.getSummary();

    assert.ok(summary.totalCalls >= 1);
    assert.equal(typeof summary.averageLatency, "number");
    assert.ok(!("_id" in summary));
  });
});

describe("writing analytics", () => {
  it("creates one record when six writes come first at once", async () => {
    await Promise.all(Array.from({ length: 6 }, () => analyticsService.startSession("race")));

    assert.equal(await Analytics.countDocuments({ sessionId: "race" }), 1);
  });

  it("never fails the call when the database does", async () => {
    const update = mock.method(Analytics, "updateOne", () => {
      throw new Error("database down");
    });

    await analyticsService.recordToolCall("one-call", "listMenu", 1, true);
    assert.equal(update.mock.callCount(), 1);
    update.mock.restore();
  });

  it("keeps the newest 500 events of a call", async () => {
    const sessionId = "long-call";

    await Analytics.collection.insertOne({
      sessionId,
      errors: [],
      timelineEvents: Array.from({ length: 500 }, (_, index) => ({
        type: "tool",
        toolName: `tool-${index}`,
      })),
    });
    await analyticsService.recordTurn(sessionId, "user", "newest");

    const { timelineEvents } = await analyticsService.getAnalytics(sessionId);

    assert.equal(timelineEvents.length, 500);
    assert.equal(timelineEvents.at(-1)?.text, "newest");
  });

  it("counts a call once when it ends twice, and not the time until the next call", async () => {
    const sessionId = "two-calls";
    const durationAfterEnding = async () => {
      await analyticsService.endSession(sessionId);
      return (await analyticsService.getAnalytics(sessionId)).durationSeconds;
    };

    await analyticsService.startSession(sessionId, restaurantId);
    await sleep(1100);
    assert.equal(await durationAfterEnding(), 1);
    assert.equal(await durationAfterEnding(), 1);

    await sleep(1500);
    await analyticsService.startSession(sessionId, restaurantId);
    assert.equal(await durationAfterEnding(), 1);
  });
});
