import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import CartPanel from "@/components/cart/CartPanel";
import ErrorState from "@/components/common/ErrorState";
import Loading from "@/components/common/Loading";
import MenuCategories from "@/components/menu/MenuCategories";
import MenuList from "@/components/menu/MenuList";
import MenuSearch from "@/components/menu/MenuSearch";
import RestaurantInfo from "@/components/restaurant/RestaurantInfo";
import TranscriptPanel from "@/components/transcript/TranscriptPanel";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fetchCart } from "@/redux/slices/cartSlice";
import { openRestaurant } from "@/redux/slices/restaurantSlice";

// On narrow screens the voice assistant and cart come before the long menu. On wide screens the
// menu scrolls with the page while the assistant and cart stay in view.
export default function RestaurantPage() {
  const { slug = "" } = useParams();
  const { hash } = useLocation();
  const dispatch = useAppDispatch();
  const { current: restaurant, error } = useAppSelector((s) => s.restaurant);
  const isReady = restaurant !== null;

  useEffect(() => {
    const opening = dispatch(openRestaurant(slug));

    // Bring back the cart from an earlier visit. A failure means the session has expired, which
    // the store handles by starting afresh.
    void opening.then((result) => {
      if (openRestaurant.fulfilled.match(result) && result.payload.sessionId) {
        void dispatch(fetchCart(result.payload.sessionId));
      }
    });

    return () => opening.abort();
  }, [dispatch, slug]);

  useEffect(() => {
    if (isReady && hash === "#cart") document.getElementById("cart")?.scrollIntoView();
  }, [isReady, hash]);

  const back = (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden className="h-4 w-4" />
      All restaurants
    </Link>
  );

  if (!restaurant)
    return (
      <div className="mx-auto max-w-2xl p-4">
        {back}
        <h1 className="sr-only">Restaurant</h1>
        {error ? (
          <ErrorState
            title="Could not open this restaurant"
            description={error}
            onRetry={() => void dispatch(openRestaurant(slug))}
          />
        ) : (
          <Loading label="Loading restaurant..." />
        )}
      </div>
    );

  return (
    <div className="mx-auto max-w-7xl px-2 pb-2">
      {back}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:grid-rows-[auto_1fr]">
        <section className="lg:col-span-4 lg:col-start-1 lg:row-start-1">
          <RestaurantInfo restaurant={restaurant} />
        </section>

        <section className="h-[26rem] lg:sticky lg:top-16 lg:col-span-5 lg:col-start-5 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-7.5rem)] lg:min-h-[28rem] lg:self-start">
          <TranscriptPanel />
        </section>

        <section
          id="cart"
          className="scroll-mt-24 lg:sticky lg:top-16 lg:col-span-3 lg:col-start-10 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-5rem)] lg:self-start lg:overflow-y-auto"
        >
          <CartPanel />
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-card p-4 lg:col-span-4 lg:col-start-1 lg:row-start-2 lg:self-start">
          <h2 className="font-semibold">Menu</h2>
          <MenuSearch />
          <MenuCategories />
          <MenuList />
        </section>
      </div>
    </div>
  );
}
