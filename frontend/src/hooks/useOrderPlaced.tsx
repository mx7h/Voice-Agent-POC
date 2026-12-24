import { useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAppDispatch } from "@/redux/hooks";
import { fetchCart, setCart } from "@/redux/slices/cartSlice";
import { orderStore } from "@/lib/storage";

// Shared "order placed" success flow, used when the user places the order from the cart and when
// the voice agent places it (LiveKit `order_placed` message).
export function useOrderPlaced() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  return useCallback(
    (orderId: string, sessionId: string, { duringCall }: { duringCall: boolean }) => {
      orderStore.add(orderId, sessionId);
      // 1. Optimistic clear — instant UX
      dispatch(setCart(null));
      if (duringCall) {
        // Leaving the page would hang up while the agent is still confirming the order.
        toast.success(
          (t) => (
            <span>
              Order placed!{" "}
              <Link
                to={`/order/${orderId}`}
                className="font-medium underline"
                onClick={() => toast.dismiss(t.id)}
              >
                View order
              </Link>
            </span>
          ),
          { duration: 15_000 },
        );
      } else {
        toast.success("Order placed!");
        navigate(`/order/${orderId}`);
      }
      // 2. Reconcile with server — guarantees correctness even if the cart change was missed
      void dispatch(fetchCart(sessionId));
    },
    [dispatch, navigate],
  );
}
