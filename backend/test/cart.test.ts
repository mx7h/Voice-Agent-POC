import { createDish, createPizza, createRestaurant } from "./support/fixtures.js";
import { createSession, LARGE, SMALL } from "./support/fixtures.js";
import { redisStore } from "./support/redis.js";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CartItemNotFoundError } from "../src/services/cart.service.js";
import { cartService, sessionService } from "../src/services/index.js";
import type { CartItem } from "../src/types/domain.js";

const { _id: restaurantId } = await createRestaurant();
const pizzaId = String((await createPizza(restaurantId))._id);
const burgerId = String((await createDish(restaurantId, { name: "Burger", basePrice: 180 }))._id);
const hiddenId = String((await createDish(restaurantId, { name: "Off", available: false }))._id);

const newSession = () => createSession(restaurantId);
const sum = (items: CartItem[], field: "quantity" | "totalPrice") =>
  items.reduce((total, item) => total + item[field], 0);

describe("adding to the cart", () => {
  it("takes prices from the menu, whatever the visitor sends", async () => {
    const cheating = [{ ...LARGE[0], price: 0, modifierOptionId: "x" }];
    const { item, cart } = await cartService.addToCart(await newSession(), pizzaId, 1, cheating);

    assert.equal(item.totalPrice, 450);
    assert.deepEqual(item.selectedModifiers, [{ ...LARGE[0], price: 150 }]);
    assert.deepEqual([cart.subtotal, cart.tax, cart.total], [450, 22.5, 472.5]);
  });

  it("puts the same choice on one line, also when the quantity is text", async () => {
    const sessionId = await newSession();

    await cartService.addToCart(sessionId, pizzaId, 1, LARGE);
    const { cart } = await cartService.addToCart(sessionId, pizzaId, "2", [
      { groupName: "size", optionName: "large" },
    ]);

    assert.equal(cart.items.length, 1);
    assert.equal(cart.items[0].quantity, 3);
    assert.equal(cart.items[0].totalPrice, 1350);
  });

  it("refuses quantities that make no sense", async () => {
    const sessionId = await newSession();

    for (const quantity of [0, -1, 1.5, "abc", 21, 1e15, 1e307]) {
      await assert.rejects(
        cartService.addToCart(sessionId, pizzaId, quantity, SMALL),
        { statusCode: 400 },
        String(quantity),
      );
    }
  });

  it("refuses more than 20 of a line in total, and keeps the cart", async () => {
    const sessionId = await newSession();

    await cartService.addToCart(sessionId, burgerId, 20);
    await assert.rejects(cartService.addToCart(sessionId, burgerId, 1), { statusCode: 400 });

    assert.equal((await cartService.getCart(sessionId)).items[0].quantity, 20);
  });

  it("refuses a 51st line", async () => {
    const sessionId = await newSession();

    await sessionService.mutate(sessionId, ({ cart }) => {
      cart.items = Array.from({ length: 50 }, (_, index) => ({
        cartItemId: String(index),
        menuId: `dish-${index}`,
        itemName: "Dish",
        quantity: 1,
        basePrice: 1,
        totalPrice: 1,
        selectedModifiers: [],
      }));
    });

    await assert.rejects(cartService.addToCart(sessionId, burgerId, 1), /full/);
  });

  it("refuses missing or malformed modifiers, and dishes that are not available", async () => {
    const sessionId = await newSession();

    for (const modifiers of [undefined, "oops"]) {
      await assert.rejects(cartService.addToCart(sessionId, pizzaId, 1, modifiers), {
        statusCode: 400,
      });
    }

    await assert.rejects(cartService.addToCart(sessionId, hiddenId, 1, []));
    await assert.rejects(cartService.addToCart("no-such-session", burgerId, 1, []), {
      statusCode: 404,
    });
  });
});

describe("removing from the cart", () => {
  it("removes one line and counts again", async () => {
    const sessionId = await newSession();

    await cartService.addToCart(sessionId, burgerId, 2);
    const { item: line } = await cartService.addToCart(sessionId, pizzaId, 1, SMALL);
    const { item, cart } = await cartService.removeFromCart(sessionId, line.cartItemId);

    assert.equal(item.itemName, "Margherita Pizza");
    assert.deepEqual(
      cart.items.map(({ itemName }) => itemName),
      ["Burger"],
    );
    assert.equal(cart.subtotal, 360);
  });

  it("says so when the line does not exist", async () => {
    await assert.rejects(
      cartService.removeFromCart(await newSession(), "nope"),
      (error) =>
        error instanceof CartItemNotFoundError &&
        error.statusCode === 404 &&
        error.message === "Cart item not found",
    );
  });

  it("removes a line once when asked five times at once", async () => {
    const sessionId = await newSession();
    const { item } = await cartService.addToCart(sessionId, burgerId, 1);

    const removals = await Promise.allSettled(
      Array.from({ length: 5 }, () => cartService.removeFromCart(sessionId, item.cartItemId)),
    );

    assert.equal(removals.filter(({ status }) => status === "fulfilled").length, 1);
  });
});

describe("a session used by several at once", () => {
  it("loses none of 30 additions made at the same time", async () => {
    const sessionId = await newSession();

    await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        index % 3 === 0
          ? cartService.addToCart(sessionId, burgerId, 1, [])
          : cartService.addToCart(sessionId, pizzaId, 1, index % 2 ? LARGE : SMALL),
      ),
    );

    const { items, subtotal } = await cartService.getCart(sessionId);
    const burgers = items.filter(({ itemName }) => itemName === "Burger");

    assert.equal(sum(burgers, "quantity"), 10);
    assert.equal(sum(items, "quantity"), 30);
    assert.equal(subtotal, sum(items, "totalPrice"));
    assert.ok(!redisStore.has(`session-lock:${sessionId}`), "the lock is released");
  });

  it("gives up after a few seconds when somebody else keeps the lock", async () => {
    const sessionId = await newSession();
    const lock = `session-lock:${sessionId}`;

    redisStore.set(lock, { value: "someone-else", expiresAt: Date.now() + 60_000 });
    await assert.rejects(cartService.clearCart(sessionId), { statusCode: 409 });

    redisStore.delete(lock);
    await cartService.clearCart(sessionId);
  });

  it("lives longer each time it is used", async () => {
    const sessionId = await newSession();
    const entry = redisStore.get(`session:${sessionId}`);

    assert.ok(entry);
    entry.expiresAt = Date.now() + 1000;
    await sessionService.getSession(sessionId);

    assert.ok(entry.expiresAt > Date.now() + 29 * 60 * 1000);
  });
});
