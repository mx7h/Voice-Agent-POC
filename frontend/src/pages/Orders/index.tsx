import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { openSignIn } from "@/redux/slices/authSlice";
import { fetchOrders } from "@/redux/slices/orderSlice";
import LoginLoading from "@/components/auth/LoginLoading";
import Loading from "@/components/common/Loading";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import { formatCurrency, formatDate } from "@/lib/format";

export default function OrdersHistoryPage() {
  const dispatch = useAppDispatch();
  const { list: orders, loading, error } = useAppSelector((s) => s.order);
  const { isReady, user } = useAppSelector((s) => s.auth);
  const userId = user?.id;

  useEffect(() => {
    if (isReady) void dispatch(fetchOrders());
  }, [dispatch, isReady, userId]);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Your orders</h1>
          <p className="min-h-5 text-sm text-muted-foreground">
            {isReady &&
              (user
                ? "Orders of your account, on every device"
                : "Orders placed from this browser")}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => void dispatch(fetchOrders())}
          disabled={!isReady || loading}
        >
          Refresh
        </Button>
      </div>

      {isReady && !user && (
        <p className="text-sm text-muted-foreground">
          Ordered on another device?
          <button
            type="button"
            className="min-h-11 px-1.5 font-medium text-foreground underline underline-offset-4"
            onClick={() => dispatch(openSignIn("Sign in to see all your orders."))}
          >
            Sign in
          </button>
        </p>
      )}

      {!isReady ? <LoginLoading /> : loading && <Loading />}
      {error && !loading && (
        <ErrorState
          title="Could not load orders"
          description={error}
          onRetry={() => void dispatch(fetchOrders())}
        />
      )}
      {isReady && !loading && !error && orders.length === 0 && (
        <EmptyState
          title="No orders yet"
          description="Orders you place will appear here."
          action={
            <Button asChild>
              <Link to="/">Choose a restaurant</Link>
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
                {o.restaurantName && <p className="mt-1 font-medium">{o.restaurantName}</p>}
                <p className="mt-1 text-sm">
                  {o.items.length} item{o.items.length === 1 ? "" : "s"}
                  {" · "}
                  <span className="text-muted-foreground">{formatDate(o.createdAt)}</span>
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
