import { createDish, createPizza, createRestaurant } from "./support/fixtures.js";
import { createSession, GUEST, SMALL } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Order } from "../src/models/order.model.js";
import { Restaurant } from "../src/models/restaurant.model.js";
import { cartService, orderService, sessionService } from "../src/services/index.js";

const { _id: restaurantId } = await createRestaurant();
const pizzaId = String((await createPizza(restaurantId))._id);
const soupId = String((await createDish(restaurantId, { name: "Soup" }))._id);
const goldId = String((await createDish(restaurantId, { name: "Gold", basePrice: 9000 }))._id);

const sessionWithSoup = async () => {
  const sessionId = await createSession(restaurantId);

  await cartService.addToCart(sessionId, soupId, 1);
  return sessionId;
};

const cartLines = async (sessionId: string) => (await cartService.getCart(sessionId)).items.length;

describe("placing an order", () => {
  it("takes the details, dishes and totals from the session, then empties the cart", async () => {
    const sessionId = await createSession(restaurantId);

    await cartService.addToCart(sessionId, pizzaId, 2, SMALL);
    const order = await orderService.placeOrder(sessionId);

    assert.equal(order.customerName, GUEST.name);
    assert.equal(order.customerPhone, GUEST.phone);
    assert.equal(order.restaurantName, "Test Diner");
    assert.equal(String(order.restaurantId), String(restaurantId));
    assert.equal(order.items[0].quantity, 2);
    assert.equal(order.total, 630);

    const session = await sessionService.getSession(sessionId);

    assert.equal(session.cart.items.length, 0);
    assert.equal(session.currentState, "order_placed");
  });

  it("creates one order when asked six times at once", async () => {
    const sessionId = await sessionWithSoup();
    const attempts = await Promise.allSettled(
      Array.from({ length: 6 }, () => orderService.placeOrder(sessionId)),
    );
    const failures = attempts.filter((attempt) => attempt.status === "rejected");

    assert.equal(failures.length, 5);
    assert.ok(failures.every(({ reason }) => reason.message === "Cart is empty"));
    assert.equal(await Order.countDocuments({ sessionId }), 1);
  });

  it("needs a name and phone number, and keeps the cart without them", async () => {
    const sessionId = await sessionWithSoup();

    await sessionService.mutate(sessionId, (session) => {
      session.customer = null;
    });

    await assert.rejects(orderService.placeOrder(sessionId), /Name and phone number/);
    assert.equal(await cartLines(sessionId), 1);
  });

  it("is refused while the restaurant is closed", async () => {
    const sessionId = await sessionWithSoup();

    await Restaurant.updateOne({ _id: restaurantId }, { isOpen: false });
    await assert.rejects(orderService.placeOrder(sessionId), /closed/);
    await Restaurant.updateOne({ _id: restaurantId }, { isOpen: true });
  });

  it("is refused above the highest total, or without a valid one", async () => {
    const sessionId = await createSession(restaurantId);

    await cartService.addToCart(sessionId, goldId, 6);
    await assert.rejects(orderService.placeOrder(sessionId), {
      statusCode: 400,
      message: /50,000/,
    });
    assert.equal(await cartLines(sessionId), 1);

    await sessionService.mutate(sessionId, ({ cart }) => {
      cart.total = NaN;
    });
    await assert.rejects(orderService.placeOrder(sessionId), { statusCode: 400 });
  });

  it("stops after five orders of one session in an hour, and keeps the cart", async () => {
    const sessionId = await createSession(restaurantId);

    for (let count = 0; count < 5; count++) {
      await cartService.addToCart(sessionId, soupId, 1);
      await orderService.placeOrder(sessionId);
    }

    await cartService.addToCart(sessionId, soupId, 1);
    await assert.rejects(orderService.placeOrder(sessionId), { statusCode: 429 });
    assert.equal(await cartLines(sessionId), 1);
  });
});

describe("orders of a session", () => {
  it("are only those of this session", async () => {
    const sessionId = await sessionWithSoup();
    const order = await orderService.placeOrder(sessionId);
    const orders = await orderService.getOrdersBySession(sessionId);

    assert.deepEqual(
      orders.map(({ orderNumber }) => orderNumber),
      [order.orderNumber],
    );
    assert.deepEqual(await orderService.getOrdersBySession("unknown"), []);
  });
});
