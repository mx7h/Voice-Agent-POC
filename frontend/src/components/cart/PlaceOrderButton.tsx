import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { placeOrder } from "@/redux/slices/orderSlice";
import { useOrderPlaced } from "@/hooks/useOrderPlaced";
import { getErrorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";

export default function PlaceOrderButton() {
  const dispatch = useAppDispatch();
  const onOrderPlaced = useOrderPlaced();
  const sessionId = useAppSelector((s) => s.session.sessionId);
  const cart = useAppSelector((s) => s.cart.cart);
  const placing = useAppSelector((s) => s.order.loading);
  const inFlightRef = useRef(false);
  // Separate from `placing`, which is also true while orders are being fetched.
  const [submitting, setSubmitting] = useState(false);
  const disabled = !sessionId || !cart || cart.items.length === 0 || placing;

  const onPlace = async () => {
    // `placing` only updates after a re-render, so a fast double click needs the ref as well.
    if (!sessionId || inFlightRef.current) return;
    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const order = await dispatch(placeOrder(sessionId)).unwrap();
      onOrderPlaced(order._id, sessionId);
    } catch (e) {
      toast.error(getErrorMessage(e, "Order failed"));
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Button size="lg" className="w-full" onClick={onPlace} disabled={disabled}>
      {submitting ? "Placing order..." : "Place order"}
    </Button>
  );
}
