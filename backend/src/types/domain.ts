/**
 * Shared domain types for the Redis session / cart and the menu documents.
 */

export interface SelectedModifier {
  groupName: string;
  optionName: string;
  price: number;
}

/** What a client (UI or agent) is allowed to send: names only, never prices. */
export interface RequestedModifier {
  groupName: string;
  optionName: string;
}

export interface CartItem {
  cartItemId: string;
  menuId: string;
  itemName: string;
  quantity: number;
  basePrice: number;
  selectedModifiers: SelectedModifier[];
  totalPrice: number;
}

export interface Cart {
  items: CartItem[];
  subtotal: number;
  tax: number;
  total: number;
}

export interface Customer {
  name: string;
  phone: string;
}

export type SessionState = "active" | "order_placed";

export interface Session {
  sessionId: string;
  /** The restaurant this session orders from. Fixed for the whole session. */
  restaurantId: string;
  /** The account it belongs to. Missing for guests. */
  userId?: string;
  /** Null until the guest fills in the details form. */
  customer: Customer | null;
  cart: Cart;
  currentState: SessionState;
  createdAt: number;
}

export interface ModifierOption {
  name: string;
  price?: number;
  available?: boolean;
  modifierGroups?: ModifierGroup[];
}

export interface ModifierGroup {
  name: string;
  required?: boolean;
  multiple?: boolean;
  minSelection?: number;
  maxSelection?: number;
  options?: ModifierOption[];
}

export interface MenuItemLike {
  _id: unknown;
  name: string;
  basePrice: number;
  available?: boolean;
  modifierGroups?: ModifierGroup[];
}
