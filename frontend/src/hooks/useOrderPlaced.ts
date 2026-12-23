import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAppDispatch } from "@/redux/hooks";
import { fetchCart, setCart } from "@/redux/slices/cartSlice";

// Shared "order placed" success flow, used when the user places the order from the cart and when
// the voice agent places it (LiveKit `order_placed` message).
export function useOrderPlaced() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  return useCallback(
    (orderId: string, sessionId: string) => {
      // 1. Optimistic clear — instant UX
      dispatch(setCart(null));
      toast.success("Order placed!");
      navigate(`/order/${orderId}`);
      // 2. Reconcile with server — guarantees correctness even if the cart change was missed
      void dispatch(fetchCart(sessionId));
    },
    [dispatch, navigate],
  );
}
