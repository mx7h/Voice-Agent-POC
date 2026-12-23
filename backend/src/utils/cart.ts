import type { Cart } from "../types/domain.js";

export const TAX_RATE = 0.05;

export const createEmptyCart = (): Cart => ({
  items: [],
  subtotal: 0,
  tax: 0,
  total: 0,
});

const roundMoney = (value: number) => Number(value.toFixed(2));

/**
 * Recalculates the cart totals in place.
 */
export const recalculateCart = (cart: Cart): Cart => {
  cart.subtotal = roundMoney(
    cart.items.reduce((sum, item) => sum + Number(item.totalPrice ?? 0), 0),
  );
  cart.tax = roundMoney(cart.subtotal * TAX_RATE);
  cart.total = roundMoney(cart.subtotal + cart.tax);

  return cart;
};

export { roundMoney };
