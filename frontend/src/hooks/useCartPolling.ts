import { useEffect } from "react";
import { cartApi } from "@/api/cart.api";
import { useAppDispatch, useAppStore } from "@/redux/hooks";
import { setCart } from "@/redux/slices/cartSlice";
import { clearSession } from "@/redux/slices/sessionSlice";
import { isSessionNotFound } from "@/lib/errors";

const POLL_INTERVAL_MS = 5000;

// Fallback for the LiveKit `cart_updated` push: re-reads the cart while a voice call is active.
export function useCartPolling(enabled: boolean, sessionId: string | null) {
  const dispatch = useAppDispatch();
  const store = useAppStore();

  useEffect(() => {
    if (!enabled || !sessionId) return;

    let active = true;
    let inFlight = false;

    const poll = async () => {
      if (inFlight) return;
      inFlight = true;

      try {
        const cart = await cartApi.get(sessionId);

        // Skip identical carts so an idle poll doesn't re-render every cart subscriber.
        if (active && JSON.stringify(cart) !== JSON.stringify(store.getState().cart.cart)) {
          dispatch(setCart(cart));
        }
      } catch (error) {
        if (!active) return;
        if (isSessionNotFound(error)) dispatch(clearSession());
        else console.warn("[CART POLLING ERROR]", error);
      } finally {
        inFlight = false;
      }
    };

    void poll();
    const interval = window.setInterval(poll, POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [enabled, sessionId, dispatch, store]);
}
