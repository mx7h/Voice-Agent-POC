import { createRestaurant } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";

import { llm, voice } from "@livekit/agents";
import { Types } from "mongoose";

import { followCall } from "../src/agent/call-record.js";
import { CallEvent } from "../src/models/call-event.model.js";
import { Call } from "../src/models/call.model.js";

const { _id: restaurantId } = await createRestaurant();

const { ConversationItemAdded, SessionUsageUpdated, Close } = voice.AgentSessionEventTypes;

/** A running call, and something that reports what happens in it as the voice library does. */
const startCall = async () => {
  const call = await Call.create({
    room: `room-${new Types.ObjectId()}`,
    sessionId: "session",
    userId: new Types.ObjectId(),
    restaurantId,
    status: "active",
    startedAt: new Date(),
    isOpen: true,
  });
  const callId = String(call._id);
  const agentSession = new EventEmitter();
  const record = followCall(agentSession as never, callId);

  return {
    agentSession,
    record,
    call: () => Call.findById(callId).lean().orFail(),
    events: () => CallEvent.find({ callId }).sort({ createdAt: 1, _id: 1 }).lean(),
  };
};

const said = (role: "user" | "assistant" | "system", content: string) => ({
  item: new llm.ChatMessage({ role, content }),
});

describe("what the agent hears in a call", () => {
  it("keeps what the customer and the agent said, and nothing else", async () => {
    const { agentSession, record, call, events } = await startCall();

    agentSession.emit(ConversationItemAdded, said("system", "You are a restaurant assistant"));
    agentSession.emit(ConversationItemAdded, said("assistant", "What would you like?"));
    agentSession.emit(ConversationItemAdded, said("user", "Two dosas"));
    agentSession.emit(ConversationItemAdded, { item: { type: "agent_handoff" } });
    await record.end("customer_left");

    assert.deepEqual((await events()).map(({ role, text }) => [role, text]).sort(), [
      ["assistant", "What would you like?"],
      ["user", "Two dosas"],
    ]);
    assert.deepEqual([(await call()).userTurns, (await call()).assistantTurns], [1, 1]);
  });

  it("keeps the latest token totals of the language model", async () => {
    const { agentSession, record, call } = await startCall();
    const usage = (inputTokens: number, outputTokens: number) => ({
      usage: {
        modelUsage: [{ type: "tts_usage" }, { type: "llm_usage", inputTokens, outputTokens }],
      },
    });

    agentSession.emit(SessionUsageUpdated, usage(100, 20));
    agentSession.emit(SessionUsageUpdated, usage(250, 45));
    await record.end("customer_left");

    assert.deepEqual([(await call()).promptTokens, (await call()).completionTokens], [250, 45]);
  });

  // LiveKit lists each model, and the adapter that switches between them with the total.
  it("counts tokens once when several language models answered", async () => {
    const { agentSession, record, call } = await startCall();

    agentSession.emit(SessionUsageUpdated, {
      usage: {
        modelUsage: [
          { type: "llm_usage", model: "first", inputTokens: 100, outputTokens: 20 },
          { type: "llm_usage", model: "FallbackAdapter", inputTokens: 350, outputTokens: 65 },
          { type: "llm_usage", model: "second", inputTokens: 250, outputTokens: 45 },
        ],
      },
    });
    await record.end("customer_left");

    assert.deepEqual([(await call()).promptTokens, (await call()).completionTokens], [350, 65]);
  });

  it("notes errors of the speech and language services", async () => {
    const { agentSession, record, events } = await startCall();

    agentSession.emit(voice.AgentSessionEventTypes.Error, {
      error: { type: "llm_error", error: new Error("rate limited"), recoverable: true },
    });
    await record.end("customer_left");

    assert.deepEqual(
      (await events()).map(({ type, text }) => [type, text]),
      [["error", "llm_error: rate limited"]],
    );
  });

  it("closes the call when the customer leaves, and keeps that reason", async () => {
    const { agentSession, record, call } = await startCall();

    agentSession.emit(Close, { reason: "participant_disconnected", error: null });
    await record.end("time_limit");

    const { status, endReason } = await call();

    assert.deepEqual([status, endReason], ["completed", "customer_left"]);
  });

  it("closes the call as failed when the voice pipeline breaks down", async () => {
    const { agentSession, record, call } = await startCall();

    agentSession.emit(Close, { reason: "error", error: { type: "stt_error" } });
    await record.end("customer_left");

    const { status, endReason } = await call();

    assert.deepEqual([status, endReason], ["failed", "error"]);
  });
});
