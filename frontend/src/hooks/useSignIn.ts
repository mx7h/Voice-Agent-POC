import { useState } from "react";
import toast from "react-hot-toast";
import { orderApi } from "@/api/order.api";
import { getErrorMessage } from "@/lib/errors";
import { orderStore } from "@/lib/storage";
import { useAppDispatch } from "@/redux/hooks";
import { signedIn } from "@/redux/slices/authSlice";
import type { User } from "@/types";

// Orders placed as a guest would be out of reach after signing out, so they join the account.
const claimGuestOrders = async () => {
  const sessionIds = orderStore.recentSessionIds();
  if (!sessionIds.length) return;
  try {
    await orderApi.claim(sessionIds);
  } catch (error) {
    console.warn("[CLAIM ORDERS ERROR]", error);
  }
};

// Runs a sign-in request and, when it works, signs the visitor in across the app.
export function useSignIn() {
  const dispatch = useAppDispatch();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // `onError` returns true for an error that it deals with itself.
  const signIn = async (
    request: () => Promise<User>,
    onError: (error: unknown) => boolean = () => false,
  ) => {
    setIsPending(true);
    setError(null);
    try {
      const user = await request();
      await claimGuestOrders();
      dispatch(signedIn(user));
      toast.success("You are signed in");
    } catch (e) {
      if (!onError(e)) setError(getErrorMessage(e, "Could not sign in"));
    } finally {
      setIsPending(false);
    }
  };

  return { signIn, isPending, error, clearError: () => setError(null) };
}
