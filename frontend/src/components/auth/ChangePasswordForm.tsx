import { useState } from "react";
import toast from "react-hot-toast";
import { authApi } from "@/api/auth.api";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import PasswordField from "./PasswordField";

const EMPTY = { currentPassword: "", newPassword: "" };

export default function ChangePasswordForm() {
  const [passwords, setPasswords] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      await authApi.changePassword(passwords);
      setPasswords(EMPTY);
      toast.success("Password changed. Other devices are signed out.");
    } catch (e) {
      setError(getErrorMessage(e, "Could not change your password"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <PasswordField
        label="Current password"
        autoComplete="current-password"
        maxLength={128}
        value={passwords.currentPassword}
        onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
      />
      <PasswordField
        label="New password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        hint="At least 8 characters. This signs you out on your other devices."
        value={passwords.newPassword}
        onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={isSaving}>
        {isSaving ? "Please wait..." : "Change password"}
      </Button>
    </form>
  );
}
