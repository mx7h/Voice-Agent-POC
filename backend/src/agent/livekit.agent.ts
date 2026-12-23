import "dotenv/config";

import { defineAgent, voice } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import * as deepgram from "@livekit/agents-plugin-deepgram";

import { connectDB } from "../config/mongodb.js";
import { connectRedis } from "../config/redis.js";

import { buildAgentInstructions, buildGreetingInstructions } from "./prompts.js";
import { AgentFunctions, type AgentClientMessage } from "./functions.js";
import { createAgentTools } from "./tools.js";

import { analyticsService, restaurantService } from "../services/index.js";

/**
 * LiveKit agent workers run separately from the Express server, so MongoDB
 * and Redis must be connected inside this worker too. Both calls are
 * idempotent: `prewarm` starts them while the process is idle and `entry`
 * simply awaits whatever is still pending.
 */
const connectBackends = () => Promise.all([connectDB(), connectRedis()]);

const loadRestaurantName = async () => {
  try {
    const restaurant = await restaurantService.getRestaurant();

    return restaurant.name || "the restaurant";
  } catch (error) {
    console.warn("[AGENT RESTAURANT LOAD ERROR]", error);

    return "the restaurant";
  }
};

export default defineAgent({
  prewarm: async () => {
    await connectBackends();
  },

  entry: async (ctx) => {
    const deepgramApiKey = process.env.DEEPGRAM_API_KEY;
    const groqApiKey = process.env.GROQ_API_KEY;
    const groqModel = process.env.GROQ_MODEL || "llama-3.1-8b-instant";

    if (!groqApiKey) {
      throw new Error("GROQ_API_KEY is missing in .env");
    }

    if (!deepgramApiKey) {
      throw new Error("DEEPGRAM_API_KEY is missing. Add it to backend/.env");
    }

    /**
     * Join the LiveKit room while the database connections come up.
     */
    await Promise.all([connectBackends(), ctx.connect()]);

    console.log("Agent DB connections ready");

    /**
     * Your LiveKit room name is the Redis session ID.
     */
    const sessionId = ctx.room.name;

    if (!sessionId) {
      throw new Error("Session ID is missing from LiveKit room name");
    }

    console.log("Waiting for participant...");

    /**
     * Everything needed before the greeting runs in parallel.
     */
    const [participant, restaurantName] = await Promise.all([
      ctx.waitForParticipant(),
      loadRestaurantName(),
      analyticsService.startSession(sessionId),
    ]);

    console.log(`Participant joined: ${participant.identity}`);

    /**
     * Pushes small updates to the customer's browser over the room's
     * data channel so the cart / order views refresh immediately.
     */
    const notifyClient = (message: AgentClientMessage) => {
      const payload = new TextEncoder().encode(JSON.stringify(message));

      ctx.room.localParticipant
        ?.publishData(payload, { reliable: true, topic: "app" })
        .catch((error) => {
          console.warn("[AGENT DATA PUBLISH ERROR]", {
            sessionId,
            type: message.type,
            error,
          });
        });
    };

    /**
     * Create business function wrapper for this call.
     */
    const functions = new AgentFunctions({ sessionId, notifyClient });

    /**
     * Define the restaurant assistant.
     */
    const agent = new voice.Agent({
      instructions: buildAgentInstructions(restaurantName),
      tools: createAgentTools(functions),
    });

    /**
     * STT → LLM → TTS pipeline.
     */
    const agentSession = new voice.AgentSession({
      stt: new deepgram.STT({
        apiKey: deepgramApiKey,
        model: "nova-3",
        language: "en",
      }),

      llm: openai.LLM.withGroq({
        apiKey: groqApiKey,
        model: groqModel,
        temperature: 0.2,
      }),

      tts: new deepgram.TTS({
        apiKey: deepgramApiKey,
        model: "aura-2-asteria-en",
      }),

      userAwayTimeout: 5 * 60 * 1000,
    });

    /**
     * Real LiveKit/Groq token tracking. LiveKit reports cumulative
     * totals, so only a changed total is written.
     */
    let lastSavedUsage = "";

    agentSession.on(voice.AgentSessionEventTypes.SessionUsageUpdated, (event) => {
      for (const usage of event.usage.modelUsage) {
        if (usage.type !== "llm_usage") continue;

        const promptTokens = Number(usage.inputTokens ?? 0);
        const completionTokens = Number(usage.outputTokens ?? 0);

        if (promptTokens + completionTokens <= 0) continue;

        const signature = `${promptTokens}:${completionTokens}`;

        if (signature === lastSavedUsage) continue;

        lastSavedUsage = signature;

        void analyticsService.recordTokenUsage(sessionId, {
          promptTokens,
          completionTokens,
        });
      }
    });

    await agentSession.start({
      agent,
      room: ctx.room,
      outputOptions: {
        transcriptionEnabled: true,
        syncTranscription: false,
      },
    });

    console.log(`Pipeline voice agent started for session: ${sessionId}`);

    /**
     * Initial greeting.
     */
    agentSession.generateReply({
      instructions: buildGreetingInstructions(restaurantName),
      allowInterruptions: true,
    });
  },
});
