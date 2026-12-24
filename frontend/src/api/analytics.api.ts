import { api } from "./axios";
import { adminKeyStore } from "@/lib/storage";

const asAdmin = () => ({ headers: { "x-admin-key": adminKeyStore.get() } });

export type AnalyticsSummary = {
  totalCalls: number;
  activeCalls?: number;
  completedCalls: number;
  failedCalls: number;
  ordersPlaced: number;

  totalTurns: number;
  totalToolCalls: number;
  totalCartUpdates: number;

  totalPromptTokens?: number;
  totalCompletionTokens?: number;
  totalTokens?: number;

  averageTurns: number;
  averageDurationSeconds?: number;

  averageLatency?: number;
};

export type TimelineEvent = {
  _id?: string;
  type: "transcript" | "tool" | "error";
  role?: "user" | "assistant" | null;
  text?: string;
  toolName?: string;
  latencyMs?: number;
  success?: boolean;
  createdAt?: string;
};

// A call as returned by the list endpoint: counters only, no timeline.
export type AnalyticsSession = {
  _id: string;
  sessionId: string;

  orderId?: string | { _id: string; total?: number; orderStatus?: string } | null;

  status?: "active" | "completed" | "failed";

  callStartedAt?: string;
  callEndedAt?: string | null;
  durationSeconds?: number;

  totalTurns?: number;
  userTurns?: number;
  assistantTurns?: number;

  totalTokens?: number;
  promptTokens?: number;
  completionTokens?: number;

  averageLatency?: number;

  toolCalls?: number;
  cartUpdates?: number;
  orderPlaced?: boolean;

  errors?: {
    message?: string;
    createdAt?: string;
  }[];

  createdAt?: string;
};

// The call with its timeline, fetched per call via `getCall`.
export type AnalyticsSessionDetail = AnalyticsSession & {
  timelineEvents?: TimelineEvent[];
};

export const analyticsApi = {
  getSummary: async (): Promise<AnalyticsSummary> => {
    const { data } = await api.get<AnalyticsSummary>("/analytics/summary", asAdmin());
    return data;
  },

  getSessions: async (): Promise<AnalyticsSession[]> => {
    const { data } = await api.get<AnalyticsSession[]>("/analytics/sessions", asAdmin());
    return data;
  },

  getCall: async (callId: string): Promise<AnalyticsSessionDetail> => {
    const { data } = await api.get<AnalyticsSessionDetail>(`/analytics/${callId}`, asAdmin());
    return data;
  },
};
