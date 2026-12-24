import { StatusCodes } from "http-status-codes";
import { randomUUID } from "crypto";

import { analyticsService, menuService, sessionService } from "./index.js";

import type {
  Cart,
  CartItem,
  RequestedModifier,
  SelectedModifier,
  Session,
} from "../types/domain.js";
import { ApiError } from "../utils/api-error.js";
import { createEmptyCart, recalculateCart, roundMoney } from "../utils/cart.js";

/** Applies to the whole cart line, also when it grows in several steps. */
const MAX_QUANTITY = 20;
const MAX_CART_LINES = 50;

const normalize = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

/**
 * Order-insensitive identity of a modifier selection, used to merge lines.
 */
const modifiersKey = (modifiers: SelectedModifier[]) =>
  modifiers
    .map((modifier) => `${normalize(modifier.groupName)}::${normalize(modifier.optionName)}`)
    .sort()
    .join("|");

/**
 * Thrown when a cart line id is not in the cart. Same 404 as any other missing
 * resource over REST; the voice agent recognises it and tells the model to
 * re-read the cart instead of retrying with a guessed id.
 */
export class CartItemNotFoundError extends ApiError {
  constructor() {
    super(StatusCodes.NOT_FOUND, "Cart item not found");
  }
}

export class CartService {
  /**
   * Get current cart
   */
  async getCart(sessionId: string): Promise<Cart> {
    const session = await sessionService.getSession(sessionId);

    return session.cart;
  }

  /**
   * Add item to cart.
   *
   * `quantity` and `selectedModifiers` come straight from untrusted callers
   * (REST body, LLM tool call), so they are validated here. Prices are never
   * taken from the caller; modifiers are resolved against the menu.
   */
  async addToCart(
    sessionId: string,
    menuId: string,
    quantity: unknown,
    selectedModifiers?: unknown,
  ) {
    const itemQuantity = this.parseQuantity(quantity);
    const requested = this.parseRequestedModifiers(selectedModifiers);

    const { restaurantId } = await sessionService.getSession(sessionId);

    const menuItem = await menuService.getMenuItem(restaurantId, menuId);

    if (menuItem.available !== true) {
      throw new ApiError(StatusCodes.CONFLICT, `${menuItem.name} is currently unavailable.`);
    }

    const modifiers = menuService.resolveSelection(menuItem, requested);

    const unitPrice = menuService.calculateItemPrice(menuItem.basePrice, modifiers);

    const lineKey = modifiersKey(modifiers);
    const menuItemId = String(menuItem._id);

    const { cart, result: item } = await this.mutateCart(sessionId, (session): CartItem => {
      const existingItem = session.cart.items.find(
        (line) => line.menuId === menuItemId && modifiersKey(line.selectedModifiers) === lineKey,
      );

      this.assertQuantity((existingItem?.quantity ?? 0) + itemQuantity, menuItem.name);

      if (existingItem) {
        existingItem.quantity += itemQuantity;
        existingItem.totalPrice = roundMoney(unitPrice * existingItem.quantity);

        return existingItem;
      }

      if (session.cart.items.length >= MAX_CART_LINES) {
        throw new ApiError(StatusCodes.BAD_REQUEST, "The cart is full.");
      }

      const newItem: CartItem = {
        cartItemId: randomUUID(),
        menuId: menuItemId,
        itemName: menuItem.name,
        quantity: itemQuantity,
        basePrice: menuItem.basePrice,
        selectedModifiers: modifiers,
        totalPrice: roundMoney(unitPrice * itemQuantity),
      };

      session.cart.items.push(newItem);

      return newItem;
    });

    return { cart, item };
  }

  /**
   * Remove a whole line from the cart. Returns the new cart and the removed line.
   */
  async removeFromCart(sessionId: string, cartItemId: string) {
    const { cart, result: item } = await this.mutateCart(sessionId, (session): CartItem => {
      const index = session.cart.items.findIndex((line) => line.cartItemId === cartItemId);

      if (index < 0) {
        throw new CartItemNotFoundError();
      }

      return session.cart.items.splice(index, 1)[0];
    });

    return { cart, item };
  }

  /**
   * Clear cart
   */
  async clearCart(sessionId: string) {
    const { cart } = await this.mutateCart(sessionId, (session) => {
      session.cart = createEmptyCart();
    });

    return cart;
  }

  /**
   * Applies a change to the cart under the session lock, recalculates the
   * totals and records the analytics event (fire and forget).
   */
  private async mutateCart<T>(
    sessionId: string,
    change: (session: Session) => T,
  ): Promise<{ cart: Cart; result: T }> {
    const { cart, result } = await sessionService.mutate(sessionId, (session) => {
      const result = change(session);
      recalculateCart(session.cart);

      return { cart: session.cart, result };
    });

    void analyticsService.recordCartUpdate(sessionId);

    console.log("[CART UPDATED]", {
      sessionId,
      items: cart.items.length,
      total: cart.total,
    });

    return { cart, result };
  }

  private assertQuantity(quantity: number, itemName: string) {
    if (quantity > MAX_QUANTITY) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `You can order at most ${MAX_QUANTITY} of ${itemName}.`,
      );
    }
  }

  private parseQuantity(value: unknown) {
    const quantity = Number(value ?? 1);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Quantity must be a positive whole number.");
    }

    return quantity;
  }

  private parseRequestedModifiers(value: unknown): RequestedModifier[] {
    if (value === undefined || value === null) {
      return [];
    }

    if (!Array.isArray(value)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "selectedModifiers must be an array.");
    }

    return value.map((modifier) => {
      // `name` is accepted as an alias of `optionName` on input only.
      const optionName = modifier?.optionName ?? modifier?.name;

      if (typeof modifier?.groupName !== "string" || typeof optionName !== "string") {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          "Each selected modifier needs a groupName and an optionName.",
        );
      }

      return { groupName: modifier.groupName, optionName };
    });
  }
}
