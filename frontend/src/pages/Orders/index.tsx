import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fetchOrders } from "@/redux/slices/orderSlice";
import Loading from "@/components/common/Loading";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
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
          <h1 className="text-2xl font-semibold">Your orders</h1>
          <p className="text-sm text-muted-foreground">Orders from this session</p>
        </div>
        <Button
          variant="outline"
          onClick={() => sessionId && dispatch(fetchOrders(sessionId))}
          disabled={!sessionId || loading}
        >
          Refresh
        </Button>
      </div>

      {sessionId && loading && <Loading />}
      {sessionId && error && !loading && (
        <ErrorState
          title="Could not load orders"
          description={error}
          onRetry={() => void dispatch(fetchOrders(sessionId))}
        />
      )}
      {settled && orders.length === 0 && (
        <EmptyState
          title="No orders yet"
          description="Orders you place will appear here."
          action={
            <Button asChild>
              <Link to="/menu">Browse the menu</Link>
            </Button>
          }
        />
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
                    #{o._id.slice(-6)}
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
