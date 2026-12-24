import { Clock, MapPin, Phone } from "lucide-react";
import type { Restaurant } from "@/types";
import FoodIcon from "../common/FoodIcon";
import RestaurantStatusBadge from "./RestaurantStatusBadge";

export default function RestaurantInfo({ restaurant }: { restaurant: Restaurant }) {
  const facts = [
    { icon: MapPin, text: restaurant.address },
    { icon: Phone, text: restaurant.phone },
    { icon: Clock, text: restaurant.openingHours },
  ].filter(({ text }) => text);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <FoodIcon label={restaurant.cuisines?.[0]} className="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold">{restaurant.name}</h1>
          {restaurant.description && (
            <p className="text-sm text-muted-foreground">{restaurant.description}</p>
          )}
        </div>
        <RestaurantStatusBadge isOpen={restaurant.isOpen} />
      </div>
      <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
        {facts.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-2">
            <Icon aria-hidden className="h-4 w-4 shrink-0" />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
