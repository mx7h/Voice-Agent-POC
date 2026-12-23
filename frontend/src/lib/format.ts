export const formatCurrency = (v: number | undefined | null, currency = "INR") =>
  typeof v === "number"
    ? new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(v)
    : "—";

export const formatTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

export const formatTimeWithSeconds = (value?: string | null) =>
  value
    ? new Date(value).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "";

export const formatDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

export const formatNumber = (value?: number) => Number(value ?? 0).toLocaleString();

export function formatDuration(seconds?: number) {
  const total = Number(seconds ?? 0);

  if (total <= 0) return "0s";

  const mins = Math.floor(total / 60);
  const secs = Math.round(total % 60);

  if (mins <= 0) return `${secs}s`;

  return `${mins}m ${secs}s`;
}

export function formatMs(value?: number) {
  const ms = Math.round(Number(value ?? 0));

  if (ms <= 0) return "0ms";

  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }

  return `${ms}ms`;
}
