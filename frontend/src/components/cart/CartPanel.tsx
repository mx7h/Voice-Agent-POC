import toast from "react-hot-toast";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { clearCart } from "@/redux/slices/cartSlice";
import CartItemRow from "./CartItemRow";
import PlaceOrderButton from "./PlaceOrderButton";
import EmptyState from "../common/EmptyState";
import { formatCurrency } from "@/lib/format";
import { getErrorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function CartPanel() {
  const dispatch = useAppDispatch();
  const sessionId = useAppSelector((s) => s.session.sessionId);
  const cart = useAppSelector((s) => s.cart.cart);
  const items = cart?.items ?? [];

  const onClear = async () => {
    if (!sessionId) return;
    try {
      await dispatch(clearCart(sessionId)).unwrap();
    } catch (e) {
      toast.error(getErrorMessage(e, "Clear failed"));
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Cart</h2>
        {items.length > 0 && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-muted-foreground">
                Clear cart
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="w-[calc(100%-1rem)] rounded-lg">
              <AlertDialogHeader>
                <AlertDialogTitle>Clear your cart?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes every item. You can add them again from the menu.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep items</AlertDialogCancel>
                <AlertDialogAction onClick={() => void onClear()}>Clear cart</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="Cart is empty"
          description="Add dishes from the menu or ask the voice assistant."
        />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {items.map((i) => (
              <CartItemRow key={i.cartItemId} item={i} />
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm tabular-nums">
            <div className="flex justify-between text-muted-foreground">
              <dt>Subtotal</dt>
              <dd>{formatCurrency(cart?.subtotal)}</dd>
            </div>
            {typeof cart?.tax === "number" && (
              <div className="flex justify-between text-muted-foreground">
                <dt>Tax</dt>
                <dd>{formatCurrency(cart.tax)}</dd>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold">
              <dt>Total</dt>
              <dd>{formatCurrency(cart?.total)}</dd>
            </div>
          </dl>
          <div className="mt-3">
            <PlaceOrderButton />
          </div>
        </>
      )}
    </div>
  );
}
