import { Schema, model } from "mongoose";

const counter = {
  type: Number,
  default: 0,
  min: 0,
};

const analyticsSchema = new Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
    },

    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: "Restaurant",
      default: null,
      index: true,
    },

    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },

    status: {
      type: String,
      enum: ["active", "completed", "failed"],
      default: "active",
    },

    callStartedAt: {
      type: Date,
      default: Date.now,
    },

    callEndedAt: {
      type: Date,
      default: null,
    },

    durationSeconds: counter,

    totalTurns: counter,
    userTurns: counter,
    assistantTurns: counter,

    /**
     * Latest cumulative LLM token usage reported by LiveKit.
     */
    totalTokens: counter,
    promptTokens: counter,
    completionTokens: counter,

    toolCalls: counter,

    cartUpdates: counter,

    /**
     * Backend tool latency. The average is derived on read:
     * totalLatency / latencySamples (only calls with a measured latency count).
     */
    totalLatency: counter,
    latencySamples: counter,

    orderPlaced: {
      type: Boolean,
      default: false,
    },

    timelineEvents: [
      {
        type: {
          type: String,
          enum: ["transcript", "tool", "order", "error"],
          required: true,
        },

        role: {
          type: String,
          enum: ["user", "assistant", null],
          default: null,
        },

        text: {
          type: String,
          default: "",
        },

        toolName: {
          type: String,
          default: "",
        },

        toolInput: {
          type: Schema.Types.Mixed,
          default: null,
        },

        toolOutput: {
          type: Schema.Types.Mixed,
          default: null,
        },

        latencyMs: {
          type: Number,
          default: 0,
        },

        success: {
          type: Boolean,
          default: true,
        },

        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    errors: [
      {
        message: String,

        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    lastEventAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  },
);

analyticsSchema.index({ createdAt: -1 });

export const Analytics = model("Analytics", analyticsSchema);
