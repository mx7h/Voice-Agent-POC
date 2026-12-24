import { StatusCodes } from "http-status-codes";
import { Types, type UpdateQuery } from "mongoose";

import { Analytics } from "../models/analytics.model.js";
import { ApiError } from "../utils/api-error.js";

export type TurnRole = "user" | "assistant";
export type AnalyticsStatus = "active" | "completed" | "failed";

const MAX_TRANSCRIPT_CHARS = 2000;
const SESSION_LIST_LIMIT = 100;

/** Only the latest entries are kept, so one record cannot grow without end. */
const MAX_TIMELINE_EVENTS = 500;
const MAX_ERRORS = 50;

const addToTimeline = (event: Record<string, unknown>) => ({
  $each: [{ ...event, createdAt: new Date() }],
  $slice: -MAX_TIMELINE_EVENTS,
});

/**
 * Order fields shown next to a call in the dashboard.
 */
const ORDER_FIELDS = "total orderStatus orderNumber";

/**
 * `toolEvents` is a legacy field that old documents may still carry.
 */
const HIDDEN_FIELDS = "-toolEvents -__v";

/**
 * Average backend tool latency is derived from two counters instead of being
 * recomputed (and stored) after every tool call. Documents written before the
 * counters existed keep their stored value.
 */
const withAverageLatency = <
  T extends {
    totalLatency?: number;
    latencySamples?: number;
    averageLatency?: number;
  },
>(
  doc: T,
) => ({
  ...doc,
  averageLatency:
    Number(doc.latencySamples) > 0
      ? Math.round(Number(doc.totalLatency) / Number(doc.latencySamples))
      : Number(doc.averageLatency ?? 0),
});

/**
 * Analytics must never break an order or a voice call, so every `record*`
 * method resolves even when the database write fails (the failure is logged).
 * Callers on the hot path can therefore fire and forget: `void service.recordX()`.
 */
export class AnalyticsService {
  /**
   * One upsert path for every analytics write.
   */
  private async write(
    label: string,
    sessionId: string,
    update: UpdateQuery<Record<string, unknown>>,
  ) {
    const document = {
      ...update,
      $set: { ...update.$set, lastEventAt: new Date() },
    };

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await Analytics.updateOne({ sessionId }, document, { upsert: true });
        return;
      } catch (error) {
        // Two writers (browser + agent) can race to create the same session;
        // the loser just retries as a plain update.
        const duplicateKey = (error as { code?: number })?.code === 11000;

        if (duplicateKey && attempt === 0) continue;

        console.warn(`[ANALYTICS ${label} ERROR]`, { sessionId, error });
        return;
      }
    }
  }

  async startSession(sessionId: string, restaurantId?: string) {
    await this.write("START", sessionId, {
      ...(restaurantId ? { $set: { restaurantId: new Types.ObjectId(restaurantId) } } : {}),
      $setOnInsert: {
        callStartedAt: new Date(),
        status: "active",
      },
    });

    // A session can have several calls. Restart the clock when the previous one has ended, so
    // the time between calls is not counted as talking.
    await Analytics.updateOne(
      { sessionId, callEndedAt: { $ne: null } },
      { $set: { callStartedAt: new Date(), callEndedAt: null, status: "active" } },
    ).catch((error) => console.warn("[ANALYTICS RESTART ERROR]", { sessionId, error }));
  }

  /**
   * A conversation turn. When `text` is given it is also added to the
   * timeline as a transcript entry.
   */
  async recordTurn(sessionId: string, role: TurnRole, text?: string) {
    const cleanText = String(text ?? "")
      .trim()
      .slice(0, MAX_TRANSCRIPT_CHARS);

    await this.write("TURN", sessionId, {
      $inc: {
        totalTurns: 1,
        [role === "user" ? "userTurns" : "assistantTurns"]: 1,
      },
      ...(cleanText
        ? {
            $push: {
              timelineEvents: addToTimeline({ type: "transcript", role, text: cleanText }),
            },
          }
        : {}),
    });
  }

  /**
   * Backend tool latency analytics.
   */
  async recordToolCall(sessionId: string, toolName: string, latencyMs = 0, success = true) {
    await this.write("TOOL", sessionId, {
      $inc: {
        toolCalls: 1,
        totalLatency: latencyMs,
        latencySamples: latencyMs > 0 ? 1 : 0,
      },
      $push: {
        timelineEvents: addToTimeline({ type: "tool", toolName, latencyMs, success }),
      },
    });
  }

  async recordCartUpdate(sessionId: string) {
    await this.write("CART", sessionId, {
      $inc: { cartUpdates: 1 },
    });
  }

  async recordOrderPlaced(sessionId: string, orderId: string) {
    await this.write("ORDER", sessionId, {
      $set: {
        orderPlaced: true,
        orderId: new Types.ObjectId(orderId),
        status: "completed",
      },
      $push: {
        timelineEvents: addToTimeline({
          type: "order",
          text: "Order placed successfully.",
          toolName: "placeOrder",
          toolOutput: { orderId },
          success: true,
        }),
      },
    });
  }

  /**
   * LiveKit reports cumulative LLM usage, so the totals are set, not added.
   */
  async recordTokenUsage(
    sessionId: string,
    usage: { promptTokens: number; completionTokens: number },
  ) {
    const promptTokens = Number(usage.promptTokens ?? 0);
    const completionTokens = Number(usage.completionTokens ?? 0);

    await this.write("TOKENS", sessionId, {
      $set: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
    });
  }

  async recordError(sessionId: string, message: string) {
    await this.write("ERROR", sessionId, {
      $push: {
        errors: { $each: [{ message, createdAt: new Date() }], $slice: -MAX_ERRORS },
        timelineEvents: addToTimeline({ type: "error", text: message, success: false }),
      },
      $set: { status: "failed" },
    });
  }

  async endSession(sessionId: string, status: AnalyticsStatus = "completed") {
    const existing = await Analytics.findOne({ sessionId }, { callStartedAt: 1, callEndedAt: 1 })
      .lean()
      .catch(() => null);

    const endedAt = new Date();

    const callSeconds =
      existing?.callStartedAt && !existing.callEndedAt
        ? Math.round((endedAt.getTime() - existing.callStartedAt.getTime()) / 1000)
        : 0;

    await this.write("END", sessionId, {
      $set: {
        callEndedAt: endedAt,
        status,
      },
      $inc: { durationSeconds: callSeconds },
    });
  }

  /**
   * One call with its full timeline.
   */
  async getAnalytics(sessionId: string) {
    const analytics = await Analytics.findOne({ sessionId })
      .select(HIDDEN_FIELDS)
      .populate("orderId", ORDER_FIELDS)
      .lean();

    if (!analytics) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Analytics not found");
    }

    return withAverageLatency(analytics);
  }

  /**
   * Latest calls without their timelines (fetch a single call for those).
   */
  async getAllAnalytics() {
    const sessions = await Analytics.find()
      .select(`-timelineEvents ${HIDDEN_FIELDS}`)
      .sort({ createdAt: -1 })
      .limit(SESSION_LIST_LIMIT)
      .populate("orderId", ORDER_FIELDS)
      .lean();

    return sessions.map(withAverageLatency);
  }

  async getSummary() {
    const [summary] = await Analytics.aggregate([
      {
        $group: {
          _id: null,

          totalCalls: { $sum: 1 },

          activeCalls: {
            $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] },
          },

          completedCalls: {
            $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
          },

          failedCalls: {
            $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
          },

          ordersPlaced: {
            $sum: { $cond: ["$orderPlaced", 1, 0] },
          },

          totalTurns: { $sum: "$totalTurns" },
          totalToolCalls: { $sum: "$toolCalls" },
          totalCartUpdates: { $sum: "$cartUpdates" },

          totalPromptTokens: { $sum: "$promptTokens" },
          totalCompletionTokens: { $sum: "$completionTokens" },
          totalTokens: { $sum: "$totalTokens" },

          averageTurns: { $avg: "$totalTurns" },
          averageDurationSeconds: { $avg: "$durationSeconds" },

          averageLatency: {
            $avg: {
              $cond: [
                { $gt: ["$latencySamples", 0] },
                { $divide: ["$totalLatency", "$latencySamples"] },
                "$averageLatency",
              ],
            },
          },
        },
      },
      { $project: { _id: 0 } },
    ]);

    return (
      summary ?? {
        totalCalls: 0,
        activeCalls: 0,
        completedCalls: 0,
        failedCalls: 0,
        ordersPlaced: 0,

        totalTurns: 0,
        totalToolCalls: 0,
        totalCartUpdates: 0,

        totalPromptTokens: 0,
        totalCompletionTokens: 0,
        totalTokens: 0,

        averageTurns: 0,
        averageDurationSeconds: 0,
        averageLatency: 0,
      }
    );
  }
}
