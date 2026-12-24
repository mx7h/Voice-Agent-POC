import { createElement } from "react";

import { foodIcon } from "@/lib/food-icons";
import { cn } from "@/lib/utils";

// A food icon on the brand tint: the one way food is pictured across the app.
export default function FoodIcon({ label, className }: { label?: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand [&_svg]:h-1/2 [&_svg]:w-1/2",
        className,
      )}
    >
      {createElement(foodIcon(label), { strokeWidth: 1.75 })}
    </span>
  );
}
