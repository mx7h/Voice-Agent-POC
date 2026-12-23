import type { Order } from "@/types";

const badgeColor: Record<Order["orderStatus"], string> = {
  pending: "bg-yellow-500/15 text-yellow-600",
  confirmed: "bg-blue-500/15 text-blue-600",
  preparing: "bg-orange-500/15 text-orange-600",
  completed: "bg-emerald-500/15 text-emerald-600",
  cancelled: "bg-red-500/15 text-red-600",
};

export default function OrderStatusBadge({ status }: { status: Order["orderStatus"] }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
        badgeColor[status] ?? "bg-muted"
      }`}
    >
      {status}
    </span>
  );
}
