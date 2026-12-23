import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fetchOrders } from "@/redux/slices/orderSlice";
import Loading from "@/components/common/Loading";
import EmptyState from "@/components/common/EmptyState";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import { formatCurrency, formatTime } from "@/lib/format";

export default function OrdersHistoryPage() {
  const dispatch = useAppDispatch();
  const sessionId = useAppSelector((s) => s.session.sessionId);
  const { list, loading, error } = useAppSelector((s) => s.order);

  // Orders are listed per session; without one there is nothing to show.
  const orders = sessionId ? list : [];
  const settled = !sessionId || (!loading && !error);

  useEffect(() => {
    if (sessionId) dispatch(fetchOrders(sessionId));
  }, [sessionId, dispatch]);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Orders History</h1>
          <p className="text-xs text-muted-foreground">Past orders for this session</p>
        </div>
        <button
          onClick={() => sessionId && dispatch(fetchOrders(sessionId))}
          disabled={!sessionId}
          className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {sessionId && loading && <Loading />}
      {sessionId && error && !loading && (
        <EmptyState title="Could not load orders" description={error} />
      )}
      {settled && orders.length === 0 && (
        <EmptyState title="No past orders yet" description="Placed orders will appear here." />
      )}

      <ul className="space-y-2">
        {orders.map((o) => (
          <li key={o._id}>
            <Link
              to={`/order/${o._id}`}
              className="flex items-center justify-between rounded-lg border border-border bg-card p-4 transition hover:bg-accent"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-mono text-xs text-muted-foreground">
                    #{o._id.slice(-8)}
                  </span>
                  <OrderStatusBadge status={o.orderStatus} />
                </div>
                <p className="mt-1 text-sm">
                  {o.items.length} item{o.items.length === 1 ? "" : "s"}
                  {" · "}
                  <span className="text-muted-foreground">{formatTime(o.createdAt)}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold">{formatCurrency(o.total)}</p>
                <p className="text-xs text-muted-foreground">View →</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
