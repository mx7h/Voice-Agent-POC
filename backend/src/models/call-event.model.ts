import { Schema, model } from "mongoose";

const RETENTION_DAYS = 90;

/** What was said, which tools ran and what went wrong in a call. Never a phone number. */
const callEventSchema = new Schema(
  {
    callId: { type: Schema.Types.ObjectId, ref: "Call", required: true },
    type: { type: String, enum: ["transcript", "tool", "error"], required: true },

    role: { type: String, enum: ["user", "assistant"] },
    text: { type: String },

    toolName: { type: String },
    success: { type: Boolean },
    latencyMs: { type: Number },

    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

callEventSchema.index({ callId: 1, createdAt: 1 });

// MongoDB deletes these by itself once they are old enough.
callEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 60 * 60 });

export const CallEvent = model("CallEvent", callEventSchema);
