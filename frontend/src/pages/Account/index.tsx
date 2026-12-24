import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import LoginLoading from "@/components/auth/LoginLoading";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { openSignIn } from "@/redux/slices/authSlice";

export default function AccountPage() {
  const dispatch = useAppDispatch();
  const { isReady, user } = useAppSelector((s) => s.auth);

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <h1 className="text-2xl font-semibold">Account</h1>
      {!isReady ? (
        <LoginLoading />
      ) : !user ? (
        <EmptyState
          title="You are not signed in"
          description="Sign in to see your account."
          action={<Button onClick={() => dispatch(openSignIn())}>Sign in</Button>}
        />
      ) : (
        <>
          <section className="rounded-lg border border-border bg-card p-4">
            <h2 className="font-semibold">Your details</h2>
            <dl className="mt-3 space-y-3 text-sm">
              {[
                ["Name", user.name],
                ["Email address", user.email],
                ["Signed in with", user.method === "google" ? "Google" : "Email and password"],
              ]
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-words font-medium">{value}</dd>
                  </div>
                ))}
            </dl>
          </section>
          {user.method === "password" && (
            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="mb-3 font-semibold">Change password</h2>
              <ChangePasswordForm />
            </section>
          )}
        </>
      )}
    </div>
  );
}
