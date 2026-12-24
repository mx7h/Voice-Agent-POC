import type { Order } from "@/types";
import { formatCurrency, formatDate } from "@/lib/format";
import OrderStatusBadge from "./OrderStatusBadge";

export default function OrderDetails({ order }: { order: Order }) {
  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-xl font-semibold">Order #{order._id.slice(-6)}</h2>

          {order.restaurantName && <p className="mt-1 font-medium">{order.restaurantName}</p>}
          <p className="mt-1 text-sm text-muted-foreground">
            Placed {formatDate(order.createdAt)} for {order.customerName}
          </p>
        </div>

        <OrderStatusBadge status={order.orderStatus} />
      </div>

      <div className="mt-5 divide-y divide-border">
        {order.items.map((item, index) => {
          const modifiers = item.selectedModifiers ?? [];

          return (
            <div key={index} className="py-3">
              <div className="flex items-start justify-between gap-4 text-sm">
                <div>
                  <p className="font-medium">
                    {item.quantity}× {item.itemName}
                  </p>

                  {modifiers.length > 0 && (
                    <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                      {modifiers.map((modifier, modifierIndex) => (
                        <p key={modifierIndex}>
                          {modifier.groupName}: {modifier.optionName}
                          {modifier.price ? <> +{formatCurrency(modifier.price)}</> : null}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <span className="font-medium">{formatCurrency(item.totalPrice)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
        <div className="flex justify-between text-muted-foreground">
          <span>Subtotal</span>
          <span>{formatCurrency(order.subtotal)}</span>
        </div>

        <div className="flex justify-between text-muted-foreground">
          <span>Tax</span>
          <span>{formatCurrency(order.tax)}</span>
        </div>

        <div className="flex justify-between pt-2 text-base font-semibold">
          <span>Total</span>
          <span>{formatCurrency(order.total)}</span>
        </div>
      </div>
    </div>
  );
}
