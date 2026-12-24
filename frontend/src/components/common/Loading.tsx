import { Loader2 } from "lucide-react";

export default function Loading({ label = "Loading..." }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
      <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />
      {label}
    </div>
  );
}
