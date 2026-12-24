import { useEffect, useMemo, useState } from "react";
import type { ElementType } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  RefreshCcw,
  ShoppingCart,
  Timer,
  User,
  Bot,
  Terminal,
  ChevronDown,
} from "lucide-react";

import {
  analyticsApi,
  type AnalyticsSession,
  type AnalyticsSessionDetail,
  type AnalyticsSummary,
  type TimelineEvent,
} from "@/api/analytics.api";
import {
  formatDate,
  formatDuration,
  formatMs,
  formatNumber,
  formatTimeWithSeconds,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import StatusBadge, { type Tone } from "@/components/common/StatusBadge";
import ErrorState from "@/components/common/ErrorState";
import Loading from "@/components/common/Loading";
import { isAdminKeyRequired } from "@/lib/errors";
import AdminKeyForm from "./AdminKeyForm";

const SESSION_TONE: Record<NonNullable<AnalyticsSession["status"]>, Tone> = {
  active: "warning",
  completed: "success",
  failed: "danger",
};

type StatCardProps = {
  label: string;
  value: string | number;
  icon: ElementType;
  helper?: string;
};

function StatCard({ label, value, icon: Icon }: StatCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <dt className="flex items-start justify-between gap-3 text-sm text-muted-foreground">
        {label}
        <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      </dt>
      <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</dd>
    </div>
  );
}

// The outcomes an operator checks first; everything else is supporting detail.
function getHeadlineStats(summary: AnalyticsSummary | null): StatCardProps[] {
  const successRate =
    summary && summary.totalCalls > 0
      ? Math.round((summary.ordersPlaced / summary.totalCalls) * 100)
      : 0;

  return [
    { label: "Total calls", value: formatNumber(summary?.totalCalls), icon: Activity },
    { label: "Orders placed", value: formatNumber(summary?.ordersPlaced), icon: ShoppingCart },
    { label: "Success rate", value: `${successRate}%`, icon: CheckCircle2 },
    {
      label: "Avg call duration",
      value: formatDuration(summary?.averageDurationSeconds),
      icon: Timer,
    },
  ];
}

function getUsageStats(summary: AnalyticsSummary | null): [string, string][] {
  return [
    ["Completed calls", formatNumber(summary?.completedCalls)],
    ["Total turns", formatNumber(summary?.totalTurns)],
    ["Tool calls", formatNumber(summary?.totalToolCalls)],
    ["Avg tool latency", formatMs(summary?.averageLatency)],
    ["Cart updates", formatNumber(summary?.totalCartUpdates)],
    ["Total tokens", formatNumber(summary?.totalTokens)],
    ["Prompt tokens", formatNumber(summary?.totalPromptTokens)],
    ["Completion tokens", formatNumber(summary?.totalCompletionTokens)],
  ];
}

function MetricList({ metrics }: { metrics: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {metrics.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-sm font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Order and error events share one layout and differ only in colour and wording.
const OUTCOME_STYLES = {
  order: {
    icon: CheckCircle2,
    iconWrap: "bg-success/15",
    iconColor: "text-success",
    box: "border-success/20 bg-success/10",
    text: "text-success",
    fallback: "Order placed successfully.",
  },
  error: {
    icon: AlertCircle,
    iconWrap: "bg-destructive/15",
    iconColor: "text-destructive",
    box: "border-destructive/20 bg-destructive/10",
    text: "text-destructive",
    fallback: "Error occurred.",
  },
} as const;

function TimelineRow({ event }: { event: TimelineEvent }) {
  if (event.type === "tool") {
    const success = event.success !== false;

    return (
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted">
          <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
        </div>

        <div className="min-w-0 flex-1 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-medium">{event.toolName || "tool"}</span>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{formatMs(event.latencyMs)}</span>

              <StatusBadge tone={success ? "success" : "danger"}>
                {success ? "success" : "failed"}
              </StatusBadge>
            </div>
          </div>

          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatTimeWithSeconds(event.createdAt)}
          </p>
        </div>
      </div>
    );
  }

  if (event.type === "order" || event.type === "error") {
    const style = OUTCOME_STYLES[event.type];
    const Icon = style.icon;

    return (
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${style.iconWrap}`}
        >
          <Icon className={`h-3.5 w-3.5 ${style.iconColor}`} />
        </div>

        <div className={`min-w-0 flex-1 rounded-lg border px-3 py-2 ${style.box}`}>
          <p className={`text-sm font-medium ${style.text}`}>{event.text || style.fallback}</p>

          {event.toolName ? (
            <p className="mt-1 font-mono text-xs text-muted-foreground">{event.toolName}</p>
          ) : null}

          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatTimeWithSeconds(event.createdAt)}
          </p>
        </div>
      </div>
    );
  }

  const isUser = event.role === "user";

  return (
    <div className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          isUser ? "bg-primary/15" : "bg-muted"
        }`}
      >
        {isUser ? (
          <User className="h-3.5 w-3.5 text-primary" />
        ) : (
          <Bot className="h-3.5 w-3.5 text-muted-foreground" />
        )}
      </div>

      <div
        className={`min-w-0 max-w-[85%] rounded-lg px-3 py-2 ${
          isUser ? "bg-primary/10" : "bg-muted/50"
        }`}
      >
        <div className={`flex items-center gap-2 ${isUser ? "flex-row-reverse" : ""}`}>
          <span className="text-xs font-medium capitalize text-muted-foreground">
            {event.role ?? "assistant"}
          </span>

          <span className="text-xs text-muted-foreground">
            {formatTimeWithSeconds(event.createdAt)}
          </span>
        </div>

        <p className="mt-1 text-sm leading-snug">{event.text || "—"}</p>
      </div>
    </div>
  );
}

function SessionCard({ session }: { session: AnalyticsSession }) {
  const [showTimeline, setShowTimeline] = useState(false);
  // The list endpoint has no timeline: the full session is fetched when the card is expanded.
  const [detail, setDetail] = useState<AnalyticsSessionDetail | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState<string | null>(null);

  const timeline = useMemo(
    () =>
      (detail?.timelineEvents ?? [])
        .slice()
        .sort(
          (a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime(),
        ),
    [detail],
  );

  const loadTimeline = async () => {
    try {
      setTimelineLoading(true);
      setTimelineError(null);

      setDetail(await analyticsApi.getSession(session.sessionId));
    } catch (err) {
      setTimelineError(err instanceof Error ? err.message : "Failed to load timeline");
    } finally {
      setTimelineLoading(false);
    }
  };

  const toggleTimeline = () => {
    if (!showTimeline) void loadTimeline();

    setShowTimeline(!showTimeline);
  };

  const metrics: [string, string][] = [
    ["Turns", formatNumber(session.totalTurns)],
    ["Tools", formatNumber(session.toolCalls)],
    ["Cart updates", formatNumber(session.cartUpdates)],
    ["Duration", formatDuration(session.durationSeconds)],

    ["User turns", formatNumber(session.userTurns)],
    ["Agent turns", formatNumber(session.assistantTurns)],
    ["Tool avg latency", formatMs(session.averageLatency)],
    ["Order placed", session.orderPlaced ? "Yes" : "No"],

    ["Total tokens", formatNumber(session.totalTokens)],
    ["Prompt tokens", formatNumber(session.promptTokens)],
    ["Completion tokens", formatNumber(session.completionTokens)],
  ];

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">
            {formatDate(session.callStartedAt ?? session.createdAt)}
          </h3>
          <p className="break-all font-mono text-xs text-muted-foreground">{session.sessionId}</p>
        </div>

        <StatusBadge tone={SESSION_TONE[session.status ?? "active"]}>
          {session.status ?? "active"}
        </StatusBadge>
      </div>

      <div className="mt-4">
        <MetricList metrics={metrics} />
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={toggleTimeline}
          aria-expanded={showTimeline}
          className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2 hover:bg-muted/50"
        >
          <div className="text-left">
            <p className="text-sm font-medium">Timeline</p>
            <p className="text-xs text-muted-foreground">
              {detail ? `${timeline.length} events` : "Show events"}
            </p>
          </div>

          <ChevronDown
            aria-hidden
            className={`h-4 w-4 shrink-0 transition-transform ${showTimeline ? "rotate-180" : ""}`}
          />
        </button>

        {showTimeline && (
          <div className="mt-3 max-h-96 space-y-3 overflow-y-auto rounded-lg border border-dashed border-border bg-muted/20 p-3 pr-1">
            {timelineLoading && !detail ? (
              <p className="text-sm text-muted-foreground">Loading timeline...</p>
            ) : timelineError && !detail ? (
              <p role="alert" className="text-sm text-destructive">
                {timelineError}
              </p>
            ) : timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">No events recorded.</p>
            ) : (
              timeline.map((event, index) => <TimelineRow key={event._id ?? index} event={event} />)
            )}
          </div>
        )}
      </div>

      {session.errors && session.errors.length > 0 && (
        <div className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {session.errors[session.errors.length - 1]?.message ?? "Session error"}
        </div>
      )}
    </div>
  );
}

export default function AnalyticsPanel() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [sessions, setSessions] = useState<AnalyticsSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState(false);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);

      const [summaryData, sessionsData] = await Promise.all([
        analyticsApi.getSummary(),
        analyticsApi.getSessions(),
      ]);

      setSummary(summaryData);
      setSessions(sessionsData);
      setNeedsKey(false);
    } catch (err) {
      if (isAdminKeyRequired(err)) {
        setNeedsKey(true);
        return;
      }

      console.error("[ANALYTICS LOAD ERROR]", err);

      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, []);

  // A refresh keeps the current numbers on screen; only the first load replaces the panel.
  if (loading && !summary) return <Loading label="Loading analytics..." />;

  if (needsKey) return <AdminKeyForm onSubmit={() => void loadAnalytics()} />;

  if (error) {
    return (
      <ErrorState
        title="Could not load analytics"
        description={error}
        onRetry={() => void loadAnalytics()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Overview</h2>
        <Button variant="outline" onClick={() => void loadAnalytics()} disabled={loading}>
          <RefreshCcw aria-hidden className={loading ? "motion-safe:animate-spin" : undefined} />
          Refresh
        </Button>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {getHeadlineStats(summary).map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </dl>

      <div className="rounded-xl border border-border bg-card p-4">
        <MetricList metrics={getUsageStats(summary)} />
      </div>

      <section className="space-y-3">
        <h2 className="pt-2 text-lg font-semibold">Recent sessions</h2>
        {sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No analytics sessions yet. Start a voice call and place an order to generate analytics.
          </p>
        ) : (
          sessions.map((session) => <SessionCard key={session._id} session={session} />)
        )}
      </section>
    </div>
  );
}
