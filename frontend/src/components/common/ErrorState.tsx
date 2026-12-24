import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry: () => void;
}

export default function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  return (
    <div role="alert" className="rounded-lg border border-destructive/30 p-6 text-center">
      <p className="flex items-center justify-center gap-2 text-base font-medium text-destructive">
        <AlertCircle aria-hidden className="h-4 w-4 shrink-0" />
        {title}
      </p>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <Button variant="outline" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
