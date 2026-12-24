import { Browser, PASSWORD, signUp, statusesOf } from "./support/browser.js";
import { createDish, createRestaurant, GUEST } from "./support/fixtures.js";
import { clearLimits, redisStore } from "./support/redis.js";

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { sessionService } from "../src/services/index.js";

const restaurantId = String((await createRestaurant())._id);
const soupId = String((await createDish(restaurantId, { name: "Soup" }))._id);
const soup = { menuId: soupId, quantity: 1 };

const EVIL = { origin: "https://evil.example" };

const owner = await signUp("owner@example.com", { name: "Olga" });
const other = await signUp("other@example.com");
const guest = new Browser();

const startSession = async (browser: Browser): Promise<string> => {
  const { sessionId } = (await browser.post("/sessions", { restaurantId })).data;

  await browser.post(`/cart/${sessionId}/items`, soup);
  return sessionId;
};

const placeOrder = async (browser: Browser) => {
  const sessionId = await startSession(browser);

  await browser.send("PUT", `/sessions/${sessionId}/customer`, GUEST);
  const { _id: orderId } = (await browser.post(`/orders/${sessionId}`)).data;

  return { sessionId, orderId, path: `/orders/${orderId}?sessionId=${sessionId}` };
};

const ownerOf = async (sessionId: string) => (await sessionService.getSession(sessionId)).userId;

beforeEach(clearLimits);

describe("a session of an account", () => {
  it("does not exist for anybody else", async () => {
    const id = await startSession(owner);
    const tryEverything = (browser: Browser) =>
      Promise.all([
        browser.get(`/sessions/${id}`),
        browser.get(`/cart/${id}`),
        browser.post(`/cart/${id}/items`, soup),
        browser.send("DELETE", `/cart/${id}`),
        browser.send("DELETE", `/sessions/${id}`),
        browser.send("PUT", `/sessions/${id}/customer`, GUEST),
        browser.post(`/orders/${id}`),
        browser.post(`/analytics/${id}/start`),
        browser.post(`/analytics/${id}/turn`, { role: "user", text: "x" }),
        browser.post(`/analytics/${id}/end`),
      ]);

    for (const stranger of [guest, other]) {
      const answers = await tryEverything(stranger);

      assert.deepEqual([...new Set(statusesOf(answers))], [404]);
      assert.equal(answers[0].message, "Session not found");
    }

    assert.equal((await other.post(`/livekit/token/${id}`)).status, 404);
    assert.equal((await owner.get(`/cart/${id}`)).data.items.length, 1);
  });

  it("begins as a guest's, and joins with the first change after signing in", async () => {
    const browser = new Browser();
    const sessionId = await startSession(browser);

    await browser.post("/auth/login", { email: "owner@example.com", password: PASSWORD });

    assert.equal((await browser.get(`/cart/${sessionId}`)).data.items.length, 1);
    assert.equal(await ownerOf(sessionId), undefined, "looking at it changes nothing");

    await browser.post(`/cart/${sessionId}/items`, soup);
    assert.equal(await ownerOf(sessionId), (await owner.user()).id);
  });

  it("goes to one of two accounts that ask at once", async () => {
    const sessionId = await startSession(guest);
    const answers = await Promise.all(
      [owner, other].map((browser) =>
        browser.send("PUT", `/sessions/${sessionId}/customer`, GUEST),
      ),
    );

    assert.deepEqual(statusesOf(answers).sort(), [200, 404]);
  });

  it("can be used by the voice agent, which has no login", async () => {
    const sessionId = await startSession(owner);

    assert.equal((await sessionService.getSession(sessionId)).sessionId, sessionId);
  });
});

describe("starting a call", () => {
  it("needs a login, and costs a guest nothing", async () => {
    const { status, message } = await guest.post(`/livekit/token/${await startSession(guest)}`);

    assert.deepEqual([status, message], [401, "Sign in to order by voice"]);
    assert.ok(![...redisStore.keys()].some((key) => key.startsWith("rate:call")));
  });

  it("cannot be done by opening an address, or from another website", async () => {
    const path = `/livekit/token/${await startSession(owner)}`;

    assert.equal((await owner.get(path)).status, 404);
    assert.equal((await owner.post(path, {}, EVIL)).status, 403);
    assert.equal((await owner.post(path)).status, 200);
  });
});

describe("the contact details of an account", () => {
  it("keep the last phone number, but not the name of an order", async () => {
    await owner.send("PUT", `/sessions/${await startSession(owner)}/customer`, GUEST);
    const { name, phone } = await owner.user();

    assert.deepEqual([name, phone], ["Olga", GUEST.phone]);
  });
});

describe("orders of an account", () => {
  it("are listed for the account, and for nobody else", async () => {
    const { orderId, path, sessionId } = await placeOrder(owner);
    const orders = (await owner.get("/me/orders")).data;

    assert.ok(orders.some(({ _id }: { _id: string }) => _id === orderId));
    assert.equal((await owner.get(`/me/orders/${orderId}`)).status, 200);
    assert.equal((await owner.get(path)).status, 200);

    assert.deepEqual((await other.get("/me/orders")).data, []);
    assert.equal((await other.get(`/me/orders/${orderId}`)).status, 404);
    assert.equal((await guest.get("/me/orders")).status, 401);
    assert.equal((await guest.get(`/me/orders/${orderId}`)).status, 401);

    for (const stranger of [guest, other]) {
      assert.equal((await stranger.get(path)).status, 404);
      assert.deepEqual((await stranger.get(`/orders?sessionId=${sessionId}`)).data, []);
    }
  });

  it("include guest orders once they are claimed", async () => {
    const { sessionId, orderId, path } = await placeOrder(guest);

    assert.equal((await guest.get(path)).status, 200);
    assert.equal((await guest.post("/me/orders/claim", { sessionIds: [sessionId] })).status, 401);
    assert.equal((await owner.post("/me/orders/claim", { sessionIds: [sessionId] })).status, 200);

    assert.equal((await owner.get(`/me/orders/${orderId}`)).status, 200);
    assert.equal((await guest.get(path)).status, 404);
  });

  it("cannot be claimed by another account", async () => {
    const { sessionId, orderId } = await placeOrder(owner);

    await other.post("/me/orders/claim", { sessionIds: [sessionId] });

    assert.equal((await owner.get(`/me/orders/${orderId}`)).status, 200);
    assert.equal((await other.get(`/me/orders/${orderId}`)).status, 404);
  });

  it("refuse malformed claims and ids", async () => {
    for (const claim of [
      {},
      { sessionIds: "x" },
      { sessionIds: [{ $ne: null }] },
      { sessionIds: Array(101).fill("x") },
      { sessionIds: [], userId: "x" },
    ]) {
      assert.equal((await owner.post("/me/orders/claim", claim)).status, 400);
    }

    assert.equal((await owner.get("/me/orders/none")).status, 400);
  });
});

describe("another website", () => {
  it("cannot change anything, and cannot read answers", async () => {
    assert.equal((await owner.post("/auth/logout", {}, EVIL)).status, 403);
    assert.equal((await owner.post("/auth/logout", {}, { origin: "null" })).status, 403);
    assert.ok(await owner.user());

    const { headers } = await owner.get("/auth/me", EVIL);
    assert.equal(headers.get("access-control-allow-origin"), process.env.CLIENT_URL);
  });

  it("cannot sign a visitor in with a form", async () => {
    const form = { ...EVIL, "content-type": "application/x-www-form-urlencoded" };
    const fields = `email=owner%40example.com&password=${PASSWORD}`;

    assert.equal((await new Browser().send("POST", "/auth/login", fields, form)).status, 403);
  });

  it("gets nothing from a cache in between", async () => {
    const { headers } = await owner.get("/auth/me");

    assert.equal(headers.get("cache-control"), "no-store");
  });
});

describe("on an https website", () => {
  const clientUrl = process.env.CLIENT_URL;
  const own = { origin: "https://shop.example" };

  beforeEach(() => {
    process.env.CLIENT_URL = `${own.origin}/`;
  });

  afterEach(() => {
    process.env.CLIENT_URL = clientUrl;
  });

  it("uses a cookie that is only sent encrypted and to this host", async () => {
    const browser = new Browser();
    const account = { email: "owner@example.com", password: PASSWORD };

    assert.equal((await browser.post("/auth/login", account, own)).status, 200);

    const cookie = browser.setCookies.at(-1) ?? "";
    assert.match(cookie, /^__Host-login=/);
    assert.match(cookie, /Secure/);
    assert.doesNotMatch(cookie, /Domain/);
    assert.ok(await browser.user());

    const plain = new Browser();
    plain.cookies.set("login", browser.cookies.get("__Host-login") as string);
    assert.equal(await plain.user(), null, "the name used over http does not count");

    await browser.post("/auth/logout", {}, own);
    assert.equal(browser.cookies.size, 0);
  });
});
