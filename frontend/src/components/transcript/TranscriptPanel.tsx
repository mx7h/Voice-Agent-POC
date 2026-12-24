import { useEffect, useRef } from "react";

import { useAppSelector } from "@/redux/hooks";
import VoiceCallButton from "./VoiceCallButton";
import { formatTime } from "@/lib/format";
import EmptyState from "../common/EmptyState";
import StatusBadge from "../common/StatusBadge";

function getRoleLabel(role: string) {
  if (role === "user") return "You";
  return "Agent";
}

export default function TranscriptPanel() {
  const { entries, status } = useAppSelector((state) => state.transcript);
  const isOpen = useAppSelector((state) => state.restaurant.current?.isOpen ?? false);
  const exampleDish = useAppSelector(
    (state) => state.menu.items.find((item) => item.available !== false)?.name,
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = scrollRef.current;

    if (!element) return;

    element.scrollTo({
      top: element.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [entries.length]);

  return (
    <div className="flex h-full flex-col rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border p-4">
        <div>
          <h2 className="font-semibold">Voice Assistant</h2>

          <p className="text-sm text-muted-foreground">Live conversation transcript</p>
        </div>

        <StatusBadge
          tone={status === "idle" ? "neutral" : status === "listening" ? "success" : "warning"}
        >
          {status}
        </StatusBadge>
      </div>

      <div
        ref={scrollRef}
        role="log"
        aria-label="Conversation"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto p-4"
      >
        {entries.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <EmptyState
              title="No conversation yet"
              description={
                isOpen
                  ? `Tap the mic, then say something like “Add one ${exampleDish ?? "coffee"}”.`
                  : "You can talk to the assistant when the restaurant opens."
              }
            />
          </div>
        ) : (
          <div className="space-y-4">
            {entries.map((entry, index) => {
              const isUser = entry.role === "user";

              return (
                <div
                  key={`${entry.timestamp}-${index}`}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`flex max-w-[85%] flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`rounded-2xl px-4 py-2 text-sm leading-relaxed ${
                        isUser
                          ? "rounded-br-sm bg-primary text-primary-foreground"
                          : "rounded-bl-sm bg-muted text-foreground"
                      }`}
                    >
                      {entry.text}
                    </div>

                    <span className="mt-1 text-xs text-muted-foreground">
                      {getRoleLabel(entry.role)} · {formatTime(entry.timestamp)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-border p-4">
        <VoiceCallButton />
      </div>
    </div>
  );
}
