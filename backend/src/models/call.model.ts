import { Schema, model } from "mongoose";

/**
 * `issued`: a token was handed out and the agent has not joined yet.
 * `abandoned`: nobody used that token.
 */
export const CALL_STATUSES = ["issued", "active", "completed", "failed", "abandoned"] as const;

export type CallStatus = (typeof CALL_STATUSES)[number];

export const END_REASONS = ["customer_left", "time_limit", "error"] as const;

export type EndReason = (typeof END_REASONS)[number];

const counter = {
  type: Number,
  default: 0,
  min: 0,
};

/** One voice call: who, where and how it went. What was said is kept apart, for 90 days. */
const callSchema = new Schema(
  {
    room: { type: String, required: true, unique: true },
    sessionId: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },

    status: { type: String, enum: CALL_STATUSES, default: "issued" },

    /** Set while the call is issued or active: an account can have only one such call. */
    isOpen: { type: Boolean },

    issuedAt: { type: Date, default: Date.now },
    startedAt: { type: Date },
    endedAt: { type: Date },
    durationSeconds: counter,
    endReason: { type: String, enum: END_REASONS },

    userTurns: counter,
    assistantTurns: counter,

    toolCalls: counter,
    toolFailures: counter,
    /** All tool calls of the call together. */
    toolLatencyMs: counter,

    cartUpdates: counter,

    /** LiveKit reports totals for the whole call so far. */
    promptTokens: counter,
    completionTokens: counter,

    /** Only when the order was placed by voice in this call. */
    orderId: { type: Schema.Types.ObjectId, ref: "Order" },
  },
  { versionKey: false },
);

callSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { isOpen: true } });
callSchema.index({ userId: 1, issuedAt: -1 });
callSchema.index({ restaurantId: 1, issuedAt: -1 });
callSchema.index({ issuedAt: -1 });

export const Call = model("Call", callSchema);
