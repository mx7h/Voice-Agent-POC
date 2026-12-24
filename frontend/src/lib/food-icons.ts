import {
  Coffee,
  CookingPot,
  createLucideIcon,
  CupSoda,
  EggFried,
  Hamburger,
  IceCreamCone,
  Leaf,
  type LucideIcon,
  Pizza,
  Salad,
  Soup,
  Sunrise,
  Utensils,
  UtensilsCrossed,
  Wheat,
} from "lucide-react";

// Lucide has no dosa: a rolled dosa on a plate, drawn on the same 24px grid.
const Dosa = createLucideIcon("dosa", [
  ["ellipse", { cx: "6", cy: "10", rx: "2", ry: "3.5", key: "end" }],
  ["path", { d: "M6 6.5h12a2 3.5 0 0 1 0 7H6", key: "roll" }],
  ["path", { d: "M2 17h20", key: "plate" }],
  ["path", { d: "M7 20h10", key: "foot" }],
]);

// First match wins, so specific words come before general ones.
const ICONS: [pattern: RegExp, icon: LucideIcon][] = [
  [/pizza/i, Pizza],
  [/burger|sandwich|wrap/i, Hamburger],
  [/combo|meal|thali/i, UtensilsCrossed],
  [/dosa|south indian/i, Dosa],
  [/egg/i, EggFried],
  [/breakfast/i, Sunrise],
  [/noodle|chinese|asian|soup|dim sum|starter/i, Soup],
  [/bread|naan|roti/i, Wheat],
  [/dessert|sweet|ice cream/i, IceCreamCone],
  [/coffee|tea/i, Coffee],
  [/drink|beverage|juice/i, CupSoda],
  [/rice|bowl|salad/i, Salad],
  [/indian|main|curry/i, CookingPot],
  [/veg/i, Leaf],
];

// Icon for a cuisine or a menu category.
export const foodIcon = (label = ""): LucideIcon =>
  ICONS.find(([pattern]) => pattern.test(label))?.[1] ?? Utensils;
