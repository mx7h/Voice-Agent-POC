import { Link } from "react-router-dom";
import { useAppSelector } from "@/redux/hooks";
import { useOnline } from "@/hooks/useOnline";

export default function StatusBar() {
  const online = useOnline();

  const sessionId = useAppSelector((state) => state.session.sessionId);

  const sessionStatus = useAppSelector((state) => state.session.status);

  const transcriptStatus = useAppSelector((state) => state.transcript.status);

  const cartLoading = useAppSelector((state) => state.cart.loading);

  const cartError = useAppSelector((state) => state.cart.error);

  const dot = (color: string) => <span className={`inline-block h-2 w-2 rounded-full ${color}`} />;

  const voiceColor =
    transcriptStatus === "listening"
      ? "bg-success"
      : transcriptStatus === "connecting" || transcriptStatus === "reconnecting"
        ? "bg-warning"
        : "bg-muted-foreground";

  const cartSyncLabel = sessionId
    ? cartLoading
      ? "syncing"
      : cartError
        ? "error"
        : "up to date"
    : "idle";

  const cartColor = sessionId
    ? cartError
      ? "bg-destructive"
      : cartLoading
        ? "bg-warning"
        : "bg-success"
    : "bg-muted-foreground";

  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          {dot(online ? "bg-success" : "bg-destructive")}
          <span>Network: {online ? "online" : "offline"}</span>
        </div>

        <div className="flex items-center gap-2">
          {dot(voiceColor)}
          <span className="capitalize">Voice: {transcriptStatus}</span>
        </div>

        <div className="flex items-center gap-2">
          {dot(cartColor)}
          <span>Cart sync: {cartSyncLabel}</span>
        </div>

        <div className="flex items-center gap-2">
          {dot(
            sessionStatus === "ready"
              ? "bg-success"
              : sessionStatus === "creating"
                ? "bg-warning"
                : sessionStatus === "error"
                  ? "bg-destructive"
                  : "bg-muted-foreground",
          )}
          <span className="capitalize">Session: {sessionStatus}</span>
        </div>

        <div className="ml-auto font-mono text-[11px]">
          ID: {sessionId ? `${sessionId.slice(0, 12)}…` : "—"}
        </div>

        <Link to="/privacy" className="hover:underline">
          Privacy
        </Link>

        <Link to="/analytics" className="hover:underline">
          Staff analytics
        </Link>
      </div>
    </footer>
  );
}
