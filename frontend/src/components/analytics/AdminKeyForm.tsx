import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminKeyStore } from "@/lib/storage";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { openSignIn } from "@/redux/slices/authSlice";
import TextField from "../common/TextField";

export default function AdminKeyForm({ onSubmit }: { onSubmit: () => void }) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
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
      {user ? (
        <p className="text-sm text-muted-foreground">
          {user.email} is not signed in as an admin. Admins sign in with Google.
        </p>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full"
          onClick={() => dispatch(openSignIn("Admins sign in with Google."))}
        >
          Sign in as admin
        </Button>
      )}
      <TextField
        label="Admin key"
        required
        type="password"
        autoComplete="off"
        value={key}
        onChange={(e) => setKey(e.target.value)}
      />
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
