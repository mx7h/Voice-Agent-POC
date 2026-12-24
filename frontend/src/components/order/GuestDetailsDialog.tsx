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
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { contactSaved } from "@/redux/slices/authSlice";
import TextField from "../common/TextField";

interface GuestDetailsDialogProps {
  sessionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submitLabel: string;
  // Runs after the details are saved; the dialog stays open and shows the error if it throws.
  onSaved: () => Promise<void> | void;
}

function GuestDetailsForm({
  sessionId,
  submitLabel,
  onSaved,
}: Pick<GuestDetailsDialogProps, "sessionId" | "submitLabel" | "onSaved">) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  // What this browser remembers of a guest may belong to somebody else than the signed-in visitor.
  const [details, setDetails] = useState(() =>
    user ? { name: user.name, phone: user.phone } : guestStore.get(),
  );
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
      if (user) dispatch(contactSaved(details));
      else guestStore.set(details);
      await onSaved();
    } catch (e) {
      setError(getErrorMessage(e, "Could not save your details"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-describedby={error ? errorId : undefined}>
      <TextField
        label="Name"
        required
        maxLength={80}
        autoComplete="name"
        value={details.name}
        onChange={(e) => setDetails({ ...details, name: e.target.value })}
      />
      <TextField
        label="Phone number"
        required
        type="tel"
        autoComplete="tel"
        value={details.phone}
        onChange={(e) => setDetails({ ...details, phone: e.target.value })}
      />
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
