import type { Order } from "@/types";
import StatusBadge, { type Tone } from "../common/StatusBadge";

const TONE: Record<Order["orderStatus"], Tone> = {
  pending: "warning",
  confirmed: "info",
  preparing: "warning",
  completed: "success",
  cancelled: "danger",
};

export default function OrderStatusBadge({ status }: { status: Order["orderStatus"] }) {
  return <StatusBadge tone={TONE[status] ?? "neutral"}>{status}</StatusBadge>;
}
