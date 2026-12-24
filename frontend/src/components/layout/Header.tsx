import { NavLink } from "react-router-dom";
import { Mic } from "lucide-react";
import { useAppSelector } from "@/redux/hooks";

const links = [
  { to: "/", label: "Home", end: true },
  { to: "/menu", label: "Menu" },
  { to: "/cart", label: "Cart" },
  { to: "/orders", label: "Orders" },
  { to: "/analytics", label: "Analytics" },
];

export default function Header() {
  const cartCount = useAppSelector(
    (s) => s.cart.cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0,
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col px-2 sm:h-14 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex items-center gap-2 px-2 pt-2 font-semibold sm:p-0">
          <Mic aria-hidden className="h-5 w-5 text-primary" />
          <span>Voice AI Ordering</span>
        </div>
        <nav aria-label="Main" className="flex items-center justify-between gap-1 py-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition sm:px-3 ${
                  isActive ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                }`
              }
            >
              {l.label}
              {l.to === "/cart" && cartCount > 0 && (
                <span className="rounded-full bg-muted px-1.5 text-xs font-semibold text-foreground">
                  {cartCount}
                  <span className="sr-only"> items</span>
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}
