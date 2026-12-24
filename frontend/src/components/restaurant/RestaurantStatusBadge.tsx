import { useAppSelector } from "@/redux/hooks";
import StatusBadge from "../common/StatusBadge";

export default function RestaurantStatusBadge() {
  const isOpen = useAppSelector((s) => s.restaurant.current?.isOpen ?? false);
  return (
    <StatusBadge tone={isOpen ? "success" : "danger"}>{isOpen ? "Open" : "Closed"}</StatusBadge>
  );
}
