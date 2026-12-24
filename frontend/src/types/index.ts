export interface Restaurant {
  _id: string;
  // Restaurants created before slugs existed have none; link with their id instead.
  slug?: string;
  cuisines?: string[];
  image?: string;
  name: string;
  description?: string;
  phone: string;
  address: string;
  email: string;
  openingHours: string;
  timezone?: string;
  isOpen: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  picture: string | null;
  // How this visitor signed in this time.
  method: "google" | "password";
  isAdmin: boolean;
}

export interface ModifierOption {
  name: string;
  price: number;
  available?: boolean;
  modifierGroups?: ModifierGroup[];
}

export interface ModifierGroup {
  name: string;
  required?: boolean;
  multiple?: boolean;
  minSelection?: number;
  maxSelection?: number;
  options: ModifierOption[];
}

export interface MenuItem {
  _id: string;
  restaurantId: string;
  name: string;
  description?: string;
  category: string;
  basePrice: number;
  image?: string;
  available: boolean;
  preparationTime?: number;
  keywords?: string[];
  modifierGroups?: ModifierGroup[];
}

export interface SelectedModifier {
  groupName: string;
  optionName: string;
  price: number;
}

// What the UI sends when adding to the cart; the backend resolves prices from the menu.
export type ModifierSelection = Pick<SelectedModifier, "groupName" | "optionName">;

export interface CartItem {
  cartItemId: string;
  menuId: string;
  itemName: string;
  basePrice: number;
  quantity: number;
  selectedModifiers?: SelectedModifier[];
  totalPrice: number;
}

// Placed orders keep the line items without the cart-only `cartItemId`.
export type OrderItem = Omit<CartItem, "cartItemId">;

export interface Cart {
  sessionId: string;
  items: CartItem[];
  subtotal: number;
  tax?: number;
  total: number;
}

export interface Order {
  _id: string;
  sessionId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  restaurantName?: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  discount?: number;
  total: number;
  orderStatus: "pending" | "confirmed" | "preparing" | "completed" | "cancelled";
  createdAt: string;
  updatedAt?: string;
}

export interface TranscriptEntry {
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}
