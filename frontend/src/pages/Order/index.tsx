import { useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fetchOrder } from "@/redux/slices/orderSlice";
import LoginLoading from "@/components/auth/LoginLoading";
import OrderDetails from "@/components/order/OrderDetails";
import Loading from "@/components/common/Loading";
import ErrorState from "@/components/common/ErrorState";

export default function OrderPage() {
  const { id } = useParams();
  const dispatch = useAppDispatch();
  const current = useAppSelector((s) => s.order.current);
  const error = useAppSelector((s) => s.order.error);
  const order = current?._id === id ? current : null;
  const hasOrder = order !== null;
  const isReady = useAppSelector((s) => s.auth.isReady);
  const userId = useAppSelector((s) => s.auth.user?.id);

  useEffect(() => {
    if (id && isReady && !hasOrder) dispatch(fetchOrder(id));
  }, [id, isReady, userId, hasOrder, dispatch]);

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Order</h1>
        <Link
          to="/"
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:underline"
        >
          Back to home
        </Link>
      </div>
      {order ? (
        <OrderDetails order={order} />
      ) : error ? (
        <ErrorState
          title="Could not load order"
          description={error}
          onRetry={() => id && void dispatch(fetchOrder(id))}
        />
      ) : !isReady ? (
        <LoginLoading />
      ) : (
        <Loading label="Loading order..." />
      )}
    </div>
  );
}
