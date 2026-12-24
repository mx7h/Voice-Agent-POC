import { Browser, signUp } from "./support/browser.js";
import { createDish, createRestaurant, createSession } from "./support/fixtures.js";
import { googleToken } from "./support/google.js";
import { clearLimits } from "./support/redis.js";

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { Types } from "mongoose";

import { Call } from "../src/models/call.model.js";
import { Restaurant } from "../src/models/restaurant.model.js";
import { User } from "../src/models/user.model.js";
import { callService, cartService, orderService } from "../src/services/index.js";
import { hashPassword } from "../src/utils/password.js";

const restaurantId = String((await createRestaurant())._id);
const soupId = String((await createDish(restaurantId, { name: "Soup" }))._id);
const sessionId = await createSession(restaurantId);

await cartService.addToCart(sessionId, soupId, 1);
const orderId = String((await orderService.placeOrder(sessionId))._id);
const call = await Call.create({
  room: "admin-test-room",
  sessionId,
  userId: new Types.ObjectId(),
  restaurantId,
  status: "active",
  startedAt: new Date(),
});
const callId = String(call._id);
await callService.recordTurn(callId, "user", "one soup please");

const KEY = { "x-admin-key": "test-admin-key" };

const signInWithGoogle = async (email: string, claims: object = {}) => {
  const browser = new Browser();
  const credential = googleToken({ sub: `google-${email}`, email, ...claims });

  await browser.post("/auth/google", { credential, startFresh: true });
  return browser;
};

/** Every admin route, with a valid request. */
const ROUTES: [method: string, path: string, body?: object][] = [
  ["GET", "/analytics/sessions"],
  ["GET", "/analytics/summary"],
  ["GET", `/analytics/${callId}`],
  ["GET", "/orders"],
  ["GET", `/orders/${orderId}`],
  ["PATCH", `/orders/${orderId}/status`, { orderStatus: "preparing" }],
  ["PATCH", `/restaurants/${restaurantId}`, { name: "Test Diner" }],
  ["PATCH", `/restaurants/${restaurantId}/status`, { isOpen: true }],
];

const statusesFor = async (browser: Browser, headers?: Record<string, string>) => {
  const statuses = new Set<number>();

  for (const [method, path, body] of ROUTES) {
    statuses.add((await browser.send(method, path, body, headers)).status);
  }

  return [...statuses];
};

afterEach(() => {
  clearLimits();
  process.env.ADMIN_API_KEY = KEY["x-admin-key"];
  process.env.ADMIN_EMAILS = "boss@gmail.com, boss@company.com";
});

describe("who gets into the admin routes", () => {
  it("nobody without a login or key", async () => {
    assert.deepEqual(await statusesFor(new Browser()), [401]);
    assert.deepEqual(await statusesFor(new Browser(), { "x-admin-key": "wrong" }), [401]);
    assert.deepEqual(await statusesFor(await signUp("asha@example.com")), [401]);
  });

  it("nobody with a key while none is set", async () => {
    delete process.env.ADMIN_API_KEY;

    assert.deepEqual(await statusesFor(new Browser(), KEY), [503]);
  });

  it("whoever knows the key", async () => {
    assert.deepEqual(await statusesFor(new Browser(), KEY), [200]);
  });

  it("an admin signed in with Google, until taken off the list", async () => {
    const boss = await signInWithGoogle("boss@gmail.com");

    assert.equal((await boss.user()).isAdmin, true);
    assert.deepEqual(await statusesFor(boss), [200]);

    process.env.ADMIN_EMAILS = "";
    assert.equal((await boss.user()).isAdmin, false);
    assert.deepEqual(await statusesFor(boss), [401]);
  });

  it("not somebody who registered an admin's address with a password", async () => {
    process.env.ADMIN_EMAILS = "squatted@gmail.com";
    const squatter = await signUp("squatted@gmail.com");

    assert.equal((await squatter.user()).isAdmin, false);
    assert.deepEqual(await statusesFor(squatter), [401]);
  });

  it("not an admin who signed in with a password", async () => {
    await signInWithGoogle("boss@gmail.com");
    await User.updateOne(
      { email: "boss@gmail.com" },
      { passwordHash: await hashPassword("a password of the boss") },
    );
    const browser = new Browser();

    await browser.post("/auth/login", {
      email: "boss@gmail.com",
      password: "a password of the boss",
    });
    assert.equal((await browser.user()).isAdmin, false);
    assert.deepEqual(await statusesFor(browser), [401]);
  });

  it("not a Google account whose address Google does not vouch for", async () => {
    const unsure = await signInWithGoogle("boss@company.com");

    assert.equal((await unsure.user()).email, "boss@company.com");
    assert.equal((await unsure.user()).isAdmin, false);
    assert.deepEqual(await statusesFor(unsure), [401]);

    const vouchedFor = await signInWithGoogle("boss@company.com", { hd: "company.com" });
    assert.equal((await vouchedFor.user()).isAdmin, true);
  });

  it("nobody through a session named twice or left empty", async () => {
    const browser = new Browser();

    assert.equal((await browser.get("/orders?sessionId=a&sessionId=b")).status, 401);
    assert.equal((await browser.get("/orders?sessionId=")).status, 401);
  });
});

describe("guessing the admin key", () => {
  it("locks a visitor out after ten wrong keys, and nobody else", async () => {
    const guesser = new Browser();
    const guess = async (key: string) =>
      (await guesser.get("/orders", { "x-admin-key": key })).status;

    for (let count = 0; count < 10; count++) assert.equal(await guess(`guess ${count}`), 401);

    assert.equal(await guess("guess 11"), 429);
    assert.equal(await guess(KEY["x-admin-key"]), 429);
    assert.equal((await new Browser().get("/orders", KEY)).status, 200);
  });

  it("does not count requests without a key", async () => {
    const browser = new Browser();

    for (let count = 0; count < 15; count++) await browser.get("/orders");

    assert.equal((await browser.get("/orders", KEY)).status, 200);
  });
});

describe("what an admin can do", () => {
  const admin = new Browser();
  const change = (path: string, body: object) => admin.send("PATCH", path, body, KEY);

  it("reads the transcript of a call", async () => {
    const { data } = await admin.get(`/analytics/${callId}`, KEY);

    assert.ok(
      data.timelineEvents.some(({ text }: { text?: string }) => text === "one soup please"),
    );
  });

  it("changes the status of an order", async () => {
    const path = `/orders/${orderId}/status`;

    assert.equal((await change(path, { orderStatus: "completed" })).data.orderStatus, "completed");
    assert.equal((await change(path, { orderStatus: "banana" })).status, 400);
    assert.equal((await change("/orders/none/status", { orderStatus: "completed" })).status, 400);
  });

  it("changes only the fields of a restaurant that are meant to be changed", async () => {
    const path = `/restaurants/${restaurantId}`;

    await change(path, { name: "Renamed", _id: "other", rating: 5 });
    const restaurant = (await Restaurant.findById(restaurantId).lean()) as object;

    assert.equal("name" in restaurant && restaurant.name, "Renamed");
    assert.ok(!("rating" in restaurant));
    assert.equal((await change(path, { unknown: 1 })).status, 400);
  });

  it("opens and closes a restaurant", async () => {
    const path = `/restaurants/${restaurantId}/status`;

    assert.equal((await change(path, { isOpen: false })).data.isOpen, false);
    assert.equal((await change(path, { isOpen: "true" })).status, 400);
    assert.equal((await change(path, { isOpen: true })).data.isOpen, true);
  });
});
