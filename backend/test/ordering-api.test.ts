import { Browser, signUp } from "./support/browser.js";
import { createDish, createPizza, createRestaurant, GUEST, LARGE } from "./support/fixtures.js";
import { redisStore } from "./support/redis.js";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

const restaurantId = String((await createRestaurant({ slug: "test-diner" }))._id);
const pizzaId = String((await createPizza(restaurantId))._id);
const soupId = String((await createDish(restaurantId, { name: "Soup" }))._id);

const otherId = String((await createRestaurant({ slug: "other-place", name: "Other" }))._id);
const noodlesId = String((await createDish(otherId, { name: "Other Noodles" }))._id);

const visitors = [
  { name: "a guest", browser: new Browser() },
  { name: "a visitor with an account", browser: await signUp("asha@example.com") },
];

for (const { name, browser } of visitors) {
  describe(`ordering on screen as ${name}`, async () => {
    const { status, data: session } = await browser.post("/sessions", { restaurantId });
    const cart = `/cart/${session.sessionId}`;

    it("starts a session", () => assert.equal(status, 201));

    it("adds a dish at the price of the menu", async () => {
      const answer = await browser.post(`${cart}/items`, {
        menuId: pizzaId,
        quantity: 1,
        selectedModifiers: [{ ...LARGE[0], price: 0 }],
      });

      assert.equal(answer.status, 201);
      assert.equal(answer.data.subtotal, 450);
    });

    it("explains what is missing", async () => {
      for (const selectedModifiers of [[], undefined]) {
        const answer = await browser.post(`${cart}/items`, {
          menuId: pizzaId,
          quantity: 1,
          selectedModifiers,
        });

        assert.equal(answer.status, 400);
      }

      const answer = await browser.post(`${cart}/items`, {
        menuId: pizzaId,
        quantity: 1,
        selectedModifiers: [],
      });
      assert.match(answer.message ?? "", /Size/);
    });

    it("keeps dishes of another restaurant out", async () => {
      const answer = await browser.post(`${cart}/items`, { menuId: noodlesId, quantity: 1 });

      assert.equal(answer.status, 404);
      assert.match(answer.message ?? "", /Menu item not found/);
    });

    it("removes a line once", async () => {
      const [line] = (await browser.get(cart)).data.items;
      const remove = () => browser.send("DELETE", `${cart}/items/${line.cartItemId}`);

      assert.deepEqual((await remove()).data.items, []);
      assert.equal((await remove()).status, 404);
    });

    it("needs valid details before ordering", async () => {
      await browser.post(`${cart}/items`, { menuId: soupId, quantity: 1 });
      const order = await browser.post(`/orders/${session.sessionId}`);

      assert.equal(order.status, 400);
      assert.match(order.message ?? "", /Name and phone/);

      for (const details of [
        {},
        { name: "A" },
        { name: " ", phone: GUEST.phone },
        { name: "A", phone: "12" },
        { name: "A", phone: "call me maybe" },
        { name: "x".repeat(81), phone: GUEST.phone },
        { name: { a: 1 }, phone: ["1"] },
      ]) {
        const answer = await browser.send(
          "PUT",
          `/sessions/${session.sessionId}/customer`,
          details,
        );
        assert.equal(answer.status, 400, JSON.stringify(details).slice(0, 60));
      }
    });

    it("places the order, which others cannot read", async () => {
      const details = { name: " Asha ", phone: "+91 99988-87776" };
      const saved = await browser.send("PUT", `/sessions/${session.sessionId}/customer`, details);

      assert.deepEqual(saved.data, { name: "Asha", phone: "+919998887776" });

      const order = await browser.post(`/orders/${session.sessionId}`);
      const path = `/orders/${order.data._id}`;
      const stranger = new Browser();

      assert.equal(order.status, 201);
      assert.equal(
        (await browser.get(`${path}?sessionId=${session.sessionId}`)).data.customerPhone,
        "+919998887776",
      );
      assert.equal((await browser.get(`/orders?sessionId=${session.sessionId}`)).data.length, 1);
      assert.equal((await stranger.get(path)).status, 401);
      assert.equal((await stranger.get(`${path}?sessionId=another`)).status, 404);
    });
  });
}

describe("restaurants", () => {
  const browser = new Browser();

  it("lists all, and finds one by its slug or id", async () => {
    assert.equal((await browser.get("/restaurants")).data.length, 2);
    assert.equal((await browser.get("/restaurants/OTHER-place")).data.name, "Other");
    assert.equal((await browser.get(`/restaurants/${restaurantId}`)).data.name, "Test Diner");
    assert.equal((await browser.get("/restaurants/nope")).status, 404);
  });

  it("shows each its own menu", async () => {
    const dishes = async (restaurant: string) =>
      (await browser.get(`/restaurants/${restaurant}/menu`)).data
        .map(({ name }: { name: string }) => name)
        .sort();

    assert.deepEqual(await dishes("other-place"), ["Other Noodles"]);
    assert.deepEqual(await dishes(restaurantId), ["Margherita Pizza", "Soup"]);
  });
});

describe("sessions", () => {
  const browser = new Browser();

  it("need a restaurant that exists", async () => {
    for (const body of [{}, { restaurantId: "x" }, { restaurantId: { $ne: null } }]) {
      assert.equal((await browser.post("/sessions", body)).status, 400, JSON.stringify(body));
    }

    const unknown = await browser.post("/sessions", { restaurantId: "f".repeat(24) });
    assert.equal(unknown.status, 404);
  });

  it("are not found when they never existed or date from before restaurants", async () => {
    redisStore.set("session:old", {
      value: JSON.stringify({ sessionId: "old", cart: { items: [] } }),
      expiresAt: 0,
    });

    for (const sessionId of ["unknown", "old"]) {
      const { status, message } = await browser.get(`/cart/${sessionId}`);

      assert.deepEqual([status, message], [404, "Session not found"]);
    }
  });
});

describe("the API", () => {
  const browser = new Browser();

  it("reports its health", async () => {
    assert.equal((await browser.get("/health")).status, 200);
  });

  it("refuses broken and oversized requests politely", async () => {
    const broken = await browser.send("POST", "/sessions", "{bad");

    assert.deepEqual([broken.status, broken.message], [400, "Invalid request"]);
    assert.equal((await browser.post("/sessions", { x: "y".repeat(200_000) })).status, 413);
  });
});
