import { useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import type { CartItem } from "@/types";
import { formatCurrency } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { removeFromCart } from "@/redux/slices/cartSlice";
import { getErrorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";

export default function CartItemRow({ item }: { item: CartItem }) {
  const dispatch = useAppDispatch();
  const sessionId = useAppSelector((s) => s.session.sessionId);
  const [removing, setRemoving] = useState(false);
  const name = item.itemName ?? "Item";

  const onRemove = async () => {
    if (!sessionId) return;
    setRemoving(true);
    try {
      await dispatch(removeFromCart({ sessionId, cartItemId: item.cartItemId })).unwrap();
    } catch (e) {
      toast.error(getErrorMessage(e, "Remove failed"));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <li className="flex items-center justify-between gap-2 py-2">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {item.quantity}× {name}
        </p>
        {item.selectedModifiers && item.selectedModifiers.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {item.selectedModifiers.map((m) => m.optionName).join(", ")}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <span className="text-sm tabular-nums">
          {formatCurrency(item.totalPrice ?? item.basePrice * item.quantity)}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          onClick={onRemove}
          disabled={removing}
          aria-label={`Remove ${name}`}
        >
          <X aria-hidden />
        </Button>
      </div>
    </li>
  );
}
