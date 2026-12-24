import { useRef, useState } from "react";
import { authApi } from "@/api/auth.api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSignIn } from "@/hooks/useSignIn";
import { passwordRequired } from "@/lib/errors";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { closeSignIn } from "@/redux/slices/authSlice";
import ConnectGoogleForm from "./ConnectGoogleForm";
import EmailForm from "./EmailForm";
import GoogleButton from "./GoogleButton";

function SignInSteps() {
  const reason = useAppSelector((s) => s.auth.signIn.reason);
  const googleClientId = useAppSelector((s) => s.auth.googleClientId);
  const { signIn, isPending, error, clearError } = useSignIn();
  const [isNewAccount, setIsNewAccount] = useState(false);
  // Set while Google waits for the password of an existing account.
  const [connecting, setConnecting] = useState<{
    credential: string;
    canStartFresh: boolean;
  } | null>(null);

  const onGoogleCredential = (credential: string) => {
    if (isPending) return;
    void signIn(
      () => authApi.signInWithGoogle({ credential }),
      (e) => {
        const details = passwordRequired(e);
        if (details) setConnecting({ credential, ...details });
        return details !== null;
      },
    );
  };

  const errorMessage = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  if (connecting)
    return (
      <>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>You already have an account</DialogTitle>
          <DialogDescription>
            Enter its password to connect Google. From then on you sign in with Google only.
          </DialogDescription>
        </DialogHeader>
        {errorMessage}
        <ConnectGoogleForm {...connecting} isPending={isPending} onSubmit={signIn} />
      </>
    );

  return (
    <>
      <DialogHeader className="pr-8 text-left">
        <DialogTitle>{isNewAccount ? "Create account" : "Sign in"}</DialogTitle>
        <DialogDescription>
          {reason ?? "Order by voice and find your orders on every device."}
        </DialogDescription>
      </DialogHeader>
      {googleClientId && (
        <>
          <GoogleButton clientId={googleClientId} onCredential={onGoogleCredential} />
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span aria-hidden className="h-px flex-1 bg-border" />
            or use your email address
            <span aria-hidden className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      {errorMessage}
      <EmailForm isNewAccount={isNewAccount} isPending={isPending} onSubmit={signIn} />
      <p className="text-center text-sm text-muted-foreground">
        {isNewAccount ? "Already have an account?" : "New here?"}
        <button
          type="button"
          className="min-h-11 px-2 font-medium text-foreground underline underline-offset-4"
          onClick={() => {
            clearError();
            setIsNewAccount(!isNewAccount);
          }}
        >
          {isNewAccount ? "Sign in" : "Create an account"}
        </button>
      </p>
    </>
  );
}

// One for the whole app, opened with `openSignIn`.
export default function SignInDialog() {
  const dispatch = useAppDispatch();
  const isOpen = useAppSelector((s) => s.auth.signIn.isOpen);
  const openerRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && dispatch(closeSignIn())}>
      <DialogContent
        className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-sm overflow-y-auto rounded-lg focus:outline-none"
        // Focus starts on the dialog, not on a field: a phone's keyboard would hide the Google button.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          openerRef.current = document.activeElement as HTMLElement | null;
          (event.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          openerRef.current?.focus();
        }}
      >
        <SignInSteps />
      </DialogContent>
    </Dialog>
  );
}
