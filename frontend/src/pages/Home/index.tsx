import { createElement, useEffect, useMemo, useState } from "react";
import { ClipboardCheck, Mic, Search, Store } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Loading from "@/components/common/Loading";
import RestaurantCard from "@/components/restaurant/RestaurantCard";
import { Button } from "@/components/ui/button";
import { foodIcon } from "@/lib/food-icons";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fetchRestaurants } from "@/redux/slices/restaurantSlice";

const STEPS = [
  { icon: Store, text: "Choose a restaurant" },
  { icon: Mic, text: "Tap the mic and say what you want" },
  { icon: ClipboardCheck, text: "Check your cart and place the order" },
];

export default function Home() {
  const dispatch = useAppDispatch();
  const { list, listLoading, listError } = useAppSelector((s) => s.restaurant);
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState<string | null>(null);

  useEffect(() => {
    void dispatch(fetchRestaurants());
  }, [dispatch]);

  const cuisines = useMemo(() => [...new Set(list.flatMap((r) => r.cuisines ?? []))], [list]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter(
      (r) =>
        (!cuisine || r.cuisines?.includes(cuisine)) &&
        [r.name, r.description, r.address, ...(r.cuisines ?? [])].some((text) =>
          text?.toLowerCase().includes(q),
        ),
    );
  }, [list, query, cuisine]);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:py-12">
      <section className="space-y-5">
        <h1 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-5xl">
          Order food just by talking
        </h1>
        <ol className="flex flex-col gap-3 text-base text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-6">
          {STEPS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2">
              <Icon aria-hidden className="h-5 w-5 shrink-0 text-brand" />
              {text}
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Restaurants" className="space-y-4">
        <div className="relative max-w-xl">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            aria-label="Search restaurants"
            placeholder="Search by restaurant, cuisine or area"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-md border border-input bg-background py-2.5 pl-9 pr-3 text-base"
          />
        </div>

        {cuisines.length > 1 && (
          <div role="group" aria-label="Filter by cuisine" className="flex flex-wrap gap-2">
            {[null, ...cuisines].map((name) => (
              <Button
                key={name ?? "all"}
                size="sm"
                variant={cuisine === name ? "default" : "outline"}
                aria-pressed={cuisine === name}
                className="rounded-full text-sm"
                onClick={() => setCuisine(name)}
              >
                {name && createElement(foodIcon(name), { "aria-hidden": true })}
                {name ?? "All"}
              </Button>
            ))}
          </div>
        )}

        {list.length === 0 && listLoading ? (
          <Loading label="Loading restaurants..." />
        ) : list.length === 0 && listError ? (
          <ErrorState
            title="Could not load restaurants"
            description={listError}
            onRetry={() => void dispatch(fetchRestaurants())}
          />
        ) : list.length === 0 ? (
          <EmptyState title="No restaurants yet" description="Please check back soon." />
        ) : shown.length === 0 ? (
          <EmptyState
            title="No matching restaurants"
            description="Try a different search or cuisine."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setCuisine(null);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((restaurant) => (
              <li key={restaurant._id}>
                <RestaurantCard restaurant={restaurant} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
