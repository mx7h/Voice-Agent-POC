import { useState } from "react";
import { authApi } from "@/api/auth.api";
import { Button } from "@/components/ui/button";
import type { User } from "@/types";
import PasswordField from "./PasswordField";

interface ConnectGoogleFormProps {
  credential: string;
  canStartFresh: boolean;
  isPending: boolean;
  onSubmit: (request: () => Promise<User>) => void;
}

// Shown when someone continues with Google and the address already has an account with a password.
export default function ConnectGoogleForm({
  credential,
  canStartFresh,
  isPending,
  onSubmit,
}: ConnectGoogleFormProps) {
  const [password, setPassword] = useState("");

  return (
    <>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isPending) onSubmit(() => authApi.signInWithGoogle({ credential, password }));
        }}
      >
        <PasswordField
          label="Password"
          autoComplete="current-password"
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending ? "Please wait..." : "Connect Google"}
        </Button>
      </form>
      {canStartFresh && (
        <div className="space-y-2 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">
            Don&apos;t know the password? Start a new account with Google. Orders of the old account
            do not move to it, and the old account can no longer be opened.
          </p>
          <Button
            variant="outline"
            className="h-10 w-full"
            disabled={isPending}
            onClick={() =>
              onSubmit(() => authApi.signInWithGoogle({ credential, startFresh: true }))
            }
          >
            Start a new account
          </Button>
        </div>
      )}
    </>
  );
}
