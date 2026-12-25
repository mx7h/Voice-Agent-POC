import { llm } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";

/**
 * Groq limits each model separately. When one is over its limit, the next one takes over for the
 * rest of the call.
 */
const FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];

export const createLanguageModel = (apiKey: string, model: string) =>
  new llm.FallbackAdapter({
    llms: [model, ...FALLBACK_MODELS.filter((name) => name !== model)].map((name) =>
      openai.LLM.withGroq({
        apiKey,
        model: name,
        temperature: 0.2,
        // These models reason before they answer, and a voice call has no time for much of that.
        ...(name.startsWith("openai/gpt-oss") && { reasoningEffort: "low" as const }),
      }),
    ),
  });
