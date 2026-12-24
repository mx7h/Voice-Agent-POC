import StatusBadge from "../common/StatusBadge";

export default function RestaurantStatusBadge({ isOpen }: { isOpen: boolean }) {
  return (
    <StatusBadge tone={isOpen ? "success" : "danger"}>{isOpen ? "Open" : "Closed"}</StatusBadge>
  );
}
