import { useMemo } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { setCategory, setQuery } from "@/redux/slices/menuSlice";
import { Button } from "@/components/ui/button";
import MenuItemCard from "./MenuItemCard";
import EmptyState from "../common/EmptyState";

export default function MenuList() {
  const dispatch = useAppDispatch();
  const { items, selectedCategory, query } = useAppSelector((s) => s.menu);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (selectedCategory && i.category !== selectedCategory) return false;
      if (!q) return true;
      return i.name.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q);
    });
  }, [items, selectedCategory, query]);

  if (items.length === 0)
    return <EmptyState title="No dishes yet" description="The menu is empty right now." />;

  if (filtered.length === 0)
    return (
      <EmptyState
        title="No matching dishes"
        description="Try a different search or category."
        action={
          <Button
            variant="outline"
            onClick={() => {
              dispatch(setQuery(""));
              dispatch(setCategory(null));
            }}
          >
            Clear filters
          </Button>
        }
      />
    );

  return (
    <div className="@container">
      <ul className="grid grid-cols-1 gap-2 @2xl:grid-cols-2">
        {filtered.map((item) => (
          <li key={item._id}>
            <MenuItemCard item={item} />
          </li>
        ))}
      </ul>
    </div>
  );
}
