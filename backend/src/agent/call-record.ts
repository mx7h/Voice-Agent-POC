import { voice } from "@livekit/agents";

import type { EndReason } from "../models/call.model.js";
import { callService } from "../services/index.js";

/**
 * Writes what happens in a call to its record. Writing happens in the background, so that nobody
 * waits for it while talking.
 */
export const followCall = (agentSession: voice.AgentSession, callId: string) => {
  const writes: Promise<unknown>[] = [];
  let ending: Promise<void> | undefined;
  let lastUsage = "";

  /** Waits for what is still being written, then closes the call. The first reason counts. */
  const end = (endReason: EndReason) =>
    (ending ??= Promise.all(writes).then(() => callService.end(callId, endReason)));

  agentSession.on(voice.AgentSessionEventTypes.ConversationItemAdded, ({ item }) => {
    if (item.type !== "message" || (item.role !== "user" && item.role !== "assistant")) return;

    writes.push(callService.recordTurn(callId, item.role, item.textContent ?? ""));
  });

  // LiveKit reports the totals so far, often unchanged.
  agentSession.on(voice.AgentSessionEventTypes.SessionUsageUpdated, ({ usage }) => {
    for (const model of usage.modelUsage) {
      if (model.type !== "llm_usage") continue;

      const promptTokens = Number(model.inputTokens ?? 0);
      const completionTokens = Number(model.outputTokens ?? 0);
      const signature = `${promptTokens}:${completionTokens}`;

      if (promptTokens + completionTokens <= 0 || signature === lastUsage) continue;

      lastUsage = signature;
      writes.push(callService.recordTokenUsage(callId, { promptTokens, completionTokens }));
    }
  });

  agentSession.on(voice.AgentSessionEventTypes.Error, ({ error }) => {
    const { type, error: cause } = error as { type: string; error?: Error };

    writes.push(callService.recordError(callId, `${type}: ${cause?.message ?? "unknown"}`));
  });

  agentSession.on(voice.AgentSessionEventTypes.Close, ({ reason, error }) => {
    void end(error || reason === voice.CloseReason.ERROR ? "error" : "customer_left");
  });

  return { end };
};
