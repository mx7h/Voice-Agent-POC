import "dotenv/config";

import { defineAgent, voice } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import * as deepgram from "@livekit/agents-plugin-deepgram";
import { DisconnectReason, RoomEvent } from "@livekit/rtc-node";

import { connectDB } from "../config/mongodb.js";
import { connectRedis } from "../config/redis.js";

import {
  buildAgentInstructions,
  buildGreetingInstructions,
  CALL_LIMIT_MESSAGE,
  DETAILS_SAVED_INSTRUCTIONS,
} from "./prompts.js";
import { followCall } from "./call-record.js";
import { AgentFunctions, type AgentClientMessage } from "./functions.js";
import { createAgentTools } from "./tools.js";

import type { EndReason } from "../models/call.model.js";
import { callService, restaurantService } from "../services/index.js";
import { MAX_CALL_MS } from "../services/call.service.js";

/**
 * LiveKit agent workers run separately from the Express server, so MongoDB
 * and Redis must be connected inside this worker too. Both calls are
 * idempotent: `prewarm` starts them while the process is idle and `entry`
 * simply awaits whatever is still pending.
 */
const connectBackends = () => Promise.all([connectDB(), connectRedis()]);

const APP_TOPIC = "app";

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

    /**
     * The caller is normally in the room already: their joining is what sends the agent. Waiting
     * for them first leaves the token unused when they have gone again.
     */
    console.log("Waiting for participant...");

    const participant = await ctx.waitForParticipant();

    console.log(`Participant joined: ${participant.identity}`);

    // The server made a record when it handed out the token. It can be claimed once.
    const call = await callService.activate(ctx.room.name ?? "");

    if (!call) {
      console.warn("[AGENT] Call refused: its token was used or has run out");

      await ctx.deleteRoom();
      return;
    }

    const callId = String(call._id);
    const { sessionId } = call;
    const restaurantId = String(call.restaurantId);

    let record: ReturnType<typeof followCall> | undefined;
    let callLimit: NodeJS.Timeout | undefined;

    const endCall = (endReason: EndReason) =>
      record ? record.end(endReason) : callService.end(callId, endReason);

    // Both are registered before anything that takes time: the job can end, and the caller can
    // hang up, while the call is still being set up.
    ctx.addShutdownCallback(async () => {
      clearTimeout(callLimit);
      await endCall("customer_left");
    });

    ctx.room.on(RoomEvent.ParticipantDisconnected, (leaver) => {
      // A lost connection is not hanging up: the voice session waits for the caller to return.
      if (leaver.disconnectReason === DisconnectReason.CLIENT_INITIATED) {
        void endCall("customer_left");
      }
    });

    try {
      const restaurant = await restaurantService.getRestaurantById(restaurantId);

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
      const functions = new AgentFunctions({ sessionId, restaurantId, callId, notifyClient });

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

      record = followCall(agentSession, callId);

      await agentSession.start({
        agent,
        room: ctx.room,
        // LiveKit would otherwise be able to keep audio and transcripts of its own, past our
        // 90 days.
        record: false,
        outputOptions: {
          transcriptionEnabled: true,
          syncTranscription: false,
        },
      });

      ctx.room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic !== APP_TOPIC || !isDetailsSaved(payload)) return;

        agentSession.generateReply({ instructions: DETAILS_SAVED_INSTRUCTIONS });
      });

      callLimit = setTimeout(() => {
        void (async () => {
          try {
            await agentSession
              .say(CALL_LIMIT_MESSAGE, { allowInterruptions: false })
              .waitForPlayout();
          } catch (error) {
            console.warn("[AGENT CALL LIMIT ERROR]", { sessionId, error });
          }

          await endCall("time_limit");
          // Deleting the room also disconnects the customer's browser.
          await ctx.deleteRoom();
        })().catch((error) => console.error("[AGENT CALL END ERROR]", { sessionId, error }));
      }, MAX_CALL_MS);

      console.log(`Pipeline voice agent started for session: ${sessionId}`);

      /**
       * Initial greeting.
       */
      agentSession.generateReply({
        instructions: buildGreetingInstructions(restaurant.name),
        allowInterruptions: true,
      });
    } catch (error) {
      await endCall("error");
      throw error;
    }
  },
});
