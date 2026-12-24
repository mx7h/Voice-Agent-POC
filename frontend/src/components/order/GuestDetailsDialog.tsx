import { useId, useState } from "react";
import { sessionApi } from "@/api/session.api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import { guestStore } from "@/lib/storage";

interface GuestDetailsDialogProps {
  sessionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submitLabel: string;
  // Runs after the details are saved; the dialog stays open and shows the error if it throws.
  onSaved: () => Promise<void> | void;
}

const inputClass =
  "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal";

function GuestDetailsForm({
  sessionId,
  submitLabel,
  onSaved,
}: Pick<GuestDetailsDialogProps, "sessionId" | "submitLabel" | "onSaved">) {
  const [details, setDetails] = useState(guestStore.get);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const errorId = useId();

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sessionId || saving) return;
    setSaving(true);
    setError(null);
    try {
      await sessionApi.setCustomer(sessionId, details);
      guestStore.set(details);
      await onSaved();
    } catch (e) {
      setError(getErrorMessage(e, "Could not save your details"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-describedby={error ? errorId : undefined}>
      <label className="block text-sm font-medium">
        Name
        <input
          required
          maxLength={80}
          autoComplete="name"
          value={details.name}
          onChange={(e) => setDetails({ ...details, name: e.target.value })}
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        Phone number
        <input
          required
          type="tel"
          autoComplete="tel"
          value={details.phone}
          onChange={(e) => setDetails({ ...details, phone: e.target.value })}
          className={inputClass}
        />
      </label>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={saving}>
        {saving ? "Please wait..." : submitLabel}
      </Button>
    </form>
  );
}

export default function GuestDetailsDialog({
  open,
  onOpenChange,
  ...form
}: GuestDetailsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-sm rounded-lg">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Your details</DialogTitle>
          <DialogDescription>So the restaurant knows who the order is for.</DialogDescription>
        </DialogHeader>
        <GuestDetailsForm {...form} />
      </DialogContent>
    </Dialog>
  );
}
