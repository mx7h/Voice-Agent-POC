import { useState } from "react";
import { authApi } from "@/api/auth.api";
import { Button } from "@/components/ui/button";
import type { User } from "@/types";
import TextField from "../common/TextField";
import PasswordField from "./PasswordField";

interface EmailFormProps {
  isNewAccount: boolean;
  isPending: boolean;
  onSubmit: (request: () => Promise<User>) => void;
}

export default function EmailForm({ isNewAccount, isPending, onSubmit }: EmailFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submitLabel = isNewAccount ? "Create account" : "Sign in";

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return;
        onSubmit(() =>
          isNewAccount
            ? authApi.register({ name, email, password })
            : authApi.signInWithPassword({ email, password }),
        );
      }}
    >
      {isNewAccount && (
        <TextField
          label="Name"
          required
          maxLength={80}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      )}
      <TextField
        label="Email address"
        required
        type="email"
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PasswordField
        label="Password"
        autoComplete={isNewAccount ? "new-password" : "current-password"}
        minLength={isNewAccount ? 8 : undefined}
        maxLength={128}
        hint={
          isNewAccount
            ? "At least 8 characters. We cannot reset a forgotten password yet, so save it somewhere safe."
            : undefined
        }
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? "Please wait..." : submitLabel}
      </Button>
    </form>
  );
}
