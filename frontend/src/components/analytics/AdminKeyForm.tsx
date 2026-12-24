import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminKeyStore } from "@/lib/storage";

export default function AdminKeyForm({ onSubmit }: { onSubmit: () => void }) {
  const [key, setKey] = useState("");
  const wasRejected = adminKeyStore.get() !== "";

  return (
    <form
      className="mx-auto max-w-sm space-y-4 rounded-xl border border-border bg-card p-6"
      onSubmit={(event) => {
        event.preventDefault();
        adminKeyStore.set(key.trim());
        onSubmit();
      }}
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <KeyRound aria-hidden className="h-4 w-4 text-brand" />
        Staff only
      </h2>
      <label className="block text-sm font-medium">
        Admin key
        <input
          required
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-base"
        />
      </label>
      {wasRejected && (
        <p role="alert" className="text-sm text-destructive">
          That key was not accepted.
        </p>
      )}
      <Button type="submit" className="w-full">
        Open analytics
      </Button>
    </form>
  );
}
