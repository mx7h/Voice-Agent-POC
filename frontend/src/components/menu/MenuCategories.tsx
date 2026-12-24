import { createElement, useMemo } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { setCategory } from "@/redux/slices/menuSlice";
import { Button } from "@/components/ui/button";
import { foodIcon } from "@/lib/food-icons";

export default function MenuCategories() {
  const dispatch = useAppDispatch();
  const items = useAppSelector((s) => s.menu.items);
  const selected = useAppSelector((s) => s.menu.selectedCategory);

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => i.category && set.add(i.category));
    return Array.from(set);
  }, [items]);

  if (categories.length === 0) return null;

  return (
    <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
      {[null, ...categories].map((category) => (
        <Button
          key={category ?? "all"}
          size="sm"
          variant={selected === category ? "default" : "outline"}
          aria-pressed={selected === category}
          className="rounded-full text-sm"
          onClick={() => dispatch(setCategory(category))}
        >
          {category && createElement(foodIcon(category), { "aria-hidden": true })}
          {category ?? "All"}
        </Button>
      ))}
    </div>
  );
}
