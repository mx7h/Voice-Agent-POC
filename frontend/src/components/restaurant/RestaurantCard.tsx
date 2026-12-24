import { Clock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { Restaurant } from "@/types";
import FoodIcon from "../common/FoodIcon";
import RestaurantStatusBadge from "./RestaurantStatusBadge";

export default function RestaurantCard({ restaurant }: { restaurant: Restaurant }) {
  const cuisines = restaurant.cuisines ?? [];

  return (
    <Link
      to={`/r/${restaurant.slug ?? restaurant._id}`}
      className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition hover:border-brand hover:shadow-md"
    >
      {restaurant.image ? (
        <img src={restaurant.image} alt="" loading="lazy" className="h-32 w-full object-cover" />
      ) : (
        <FoodIcon
          label={cuisines[0]}
          className="h-32 w-full rounded-none [&_svg]:h-14 [&_svg]:w-14"
        />
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-semibold">{restaurant.name}</h2>
          <RestaurantStatusBadge isOpen={restaurant.isOpen} />
        </div>
        {restaurant.description && (
          <p className="text-sm text-muted-foreground">{restaurant.description}</p>
        )}
        {cuisines.length > 0 && <p className="text-sm font-medium">{cuisines.join(" · ")}</p>}
        <div className="mt-auto space-y-1 pt-1 text-sm text-muted-foreground">
          <p className="flex items-center gap-2">
            <MapPin aria-hidden className="h-4 w-4 shrink-0" />
            {restaurant.address}
          </p>
          <p className="flex items-center gap-2">
            <Clock aria-hidden className="h-4 w-4 shrink-0" />
            {restaurant.openingHours}
          </p>
        </div>
      </div>
    </Link>
  );
}
