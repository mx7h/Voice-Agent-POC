import { ReceiptText, ShoppingCart, Store } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { useAppSelector } from "@/redux/hooks";
import UserMenu from "../auth/UserMenu";
import BrandMark from "../common/BrandMark";

// The narrowest phones have no room for everything: the logo leads to the restaurants too.
const links = [
  {
    to: "/",
    label: "Restaurants",
    icon: Store,
    end: true,
    visibility: "max-[359px]:hidden",
  },
  { to: "/orders", label: "Orders", icon: ReceiptText },
];

const linkClass =
  "inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition sm:px-3";

export default function Header() {
  const restaurant = useAppSelector((s) => s.restaurant.current);
  const cartCount = useAppSelector(
    (s) => s.cart.cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0,
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-2 sm:px-4">
        <Link to="/" className="flex min-h-11 min-w-11 items-center gap-2 font-semibold">
          <BrandMark />
          <span className="sr-only sm:not-sr-only">Voice AI Ordering</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          {links.map(({ to, label, icon: Icon, end, visibility = "" }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `${linkClass} ${visibility} ${isActive ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`
              }
            >
              <Icon aria-hidden className="h-4 w-4 max-[400px]:hidden" />
              {label}
            </NavLink>
          ))}
          {restaurant && cartCount > 0 && (
            <Link
              to={`/r/${restaurant.slug ?? restaurant._id}#cart`}
              className={`${linkClass} hover:bg-accent`}
            >
              <ShoppingCart aria-hidden className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">Cart</span>
              <span className="rounded-full bg-brand px-1.5 text-xs font-semibold text-brand-foreground">
                {cartCount}
                <span className="sr-only"> items</span>
              </span>
            </Link>
          )}
          <UserMenu />
        </nav>
      </div>
    </header>
  );
}
