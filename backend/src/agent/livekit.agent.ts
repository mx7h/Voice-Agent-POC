import "dotenv/config";

import { defineAgent, voice } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import * as deepgram from "@livekit/agents-plugin-deepgram";
import { RoomEvent } from "@livekit/rtc-node";

import { connectDB } from "../config/mongodb.js";
import { connectRedis } from "../config/redis.js";

import {
  buildAgentInstructions,
  buildGreetingInstructions,
  CALL_LIMIT_MESSAGE,
  DETAILS_SAVED_INSTRUCTIONS,
} from "./prompts.js";
import { AgentFunctions, type AgentClientMessage } from "./functions.js";
import { createAgentTools } from "./tools.js";

import { analyticsService, restaurantService, sessionService } from "../services/index.js";
import { isFirstCallInRoom, sessionIdFromRoomName } from "../utils/call-room.js";

/**
 * LiveKit agent workers run separately from the Express server, so MongoDB
 * and Redis must be connected inside this worker too. Both calls are
 * idempotent: `prewarm` starts them while the process is idle and `entry`
 * simply awaits whatever is still pending.
 */
const connectBackends = () => Promise.all([connectDB(), connectRedis()]);

const APP_TOPIC = "app";

/** Calls cost speech and LLM credit for as long as they are open. */
const MAX_CALL_MS = (Number(process.env.MAX_CALL_MINUTES) || 10) * 60 * 1000;

/** The restaurant the customer chose before calling. */
const loadRestaurant = async (sessionId: string) => {
  const { restaurantId } = await sessionService.getSession(sessionId);

  return restaurantService.getRestaurantById(restaurantId);
};

const isDetailsSaved = (payload: Uint8Array) => {
  try {
    return JSON.parse(new TextDecoder().decode(payload))?.type === "details_saved";
  } catch {
    return false;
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

    const roomName = ctx.room.name ?? "";
    const sessionId = sessionIdFromRoomName(roomName);

    if (!sessionId) {
      throw new Error("Session ID is missing from LiveKit room name");
    }

    if (!(await isFirstCallInRoom(roomName))) {
      console.warn("[AGENT] Call refused: its token was used before", { sessionId });

      await ctx.deleteRoom();
      return;
    }

    console.log("Waiting for participant...");

    /**
     * Everything needed before the greeting runs in parallel.
     */
    const [participant, restaurant] = await Promise.all([
      ctx.waitForParticipant(),
      loadRestaurant(sessionId),
    ]);

    const restaurantId = String(restaurant._id);

    void analyticsService.startSession(sessionId, restaurantId);

    console.log(`Participant joined: ${participant.identity}`);

    /**
     * Pushes small updates to the customer's browser over the room's
     * data channel so the cart / order views refresh immediately.
     */
    const notifyClient = (message: AgentClientMessage) => {
      const payload = new TextEncoder().encode(JSON.stringify(message));

      ctx.room.localParticipant
        ?.publishData(payload, { reliable: true, topic: APP_TOPIC })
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
    const functions = new AgentFunctions({ sessionId, restaurantId, notifyClient });

    /**
     * Define the restaurant assistant.
     */
    const agent = new voice.Agent({
      instructions: buildAgentInstructions(restaurant.name),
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

    ctx.room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
      if (topic !== APP_TOPIC || !isDetailsSaved(payload)) return;

      agentSession.generateReply({ instructions: DETAILS_SAVED_INSTRUCTIONS });
    });

    const callLimit = setTimeout(() => {
      void (async () => {
        try {
          await agentSession
            .say(CALL_LIMIT_MESSAGE, { allowInterruptions: false })
            .waitForPlayout();
        } catch (error) {
          console.warn("[AGENT CALL LIMIT ERROR]", { sessionId, error });
        }

        // Deleting the room also disconnects the customer's browser.
        await ctx.deleteRoom();
      })().catch((error) => console.error("[AGENT CALL END ERROR]", { sessionId, error }));
    }, MAX_CALL_MS);

    ctx.addShutdownCallback(async () => clearTimeout(callLimit));

    console.log(`Pipeline voice agent started for session: ${sessionId}`);

    /**
     * Initial greeting.
     */
    agentSession.generateReply({
      instructions: buildGreetingInstructions(restaurant.name),
      allowInterruptions: true,
    });
  },
});
