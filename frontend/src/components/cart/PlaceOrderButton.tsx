import { useState } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { placeOrder } from "@/redux/slices/orderSlice";
import { useOrderPlaced } from "@/hooks/useOrderPlaced";
import { Button } from "@/components/ui/button";
import GuestDetailsDialog from "../order/GuestDetailsDialog";

export default function PlaceOrderButton() {
  const dispatch = useAppDispatch();
  const onOrderPlaced = useOrderPlaced();
  const sessionId = useAppSelector((s) => s.session.sessionId);
  const hasItems = useAppSelector((s) => !!s.cart.cart?.items.length);
  const isOpen = useAppSelector((s) => s.restaurant.current?.isOpen ?? false);
  const inCall = useAppSelector((s) => s.transcript.status !== "idle");
  const [detailsOpen, setDetailsOpen] = useState(false);

  // The dialog blocks a second submit, and shows the message if this throws.
  const onSaved = async () => {
    if (!sessionId) return;
    const order = await dispatch(placeOrder(sessionId)).unwrap();
    setDetailsOpen(false);
    onOrderPlaced(order._id, sessionId, { duringCall: inCall });
  };

  return (
    <>
      <Button
        size="lg"
        className="w-full"
        onClick={() => setDetailsOpen(true)}
        disabled={!sessionId || !hasItems || !isOpen}
      >
        Place order
      </Button>
      {!isOpen && (
        <p className="mt-2 text-center text-sm text-muted-foreground">
          The restaurant is closed. Your cart is kept for now.
        </p>
      )}
      <GuestDetailsDialog
        sessionId={sessionId}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        submitLabel="Place order"
        onSaved={onSaved}
      />
    </>
  );
}
