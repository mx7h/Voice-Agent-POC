import { Browser, repeat, signUp } from "./support/browser.js";
import { createDish, createRestaurant, createSession, GUEST } from "./support/fixtures.js";
import { clearLimits, redisStore } from "./support/redis.js";

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { Restaurant } from "../src/models/restaurant.model.js";
import { cartService } from "../src/services/index.js";
import { networkOf } from "../src/utils/network.js";

const restaurantId = String((await createRestaurant())._id);
const soupId = String((await createDish(restaurantId, { name: "Soup" }))._id);
const caller = await signUp("caller@example.com");
const secondCaller = await signUp("second-caller@example.com");

const TOTAL = "rate:call-total:all";

const askForCall = (browser: Browser, sessionId: string) => browser.post("/calls", { sessionId });

beforeEach(clearLimits);

/** Checks that exactly the given number of requests is let through. */
const assertLimit = (statuses: number[], limit: number, accepted: number) => {
  assert.ok(
    statuses.slice(0, limit).every((status) => status === accepted),
    statuses.join(" "),
  );
  assert.equal(statuses[limit], 429);
};

/** The limit of the account is not the point of a test about addresses or totals. */
const callAgain = async (browser: Browser, sessionId: string) => {
  for (const key of redisStore.keys()) if (key.startsWith("rate:call:")) redisStore.delete(key);

  return askForCall(browser, sessionId);
};

describe("changes on screen", () => {
  it("allows ten orders an hour from one address", async () => {
    const browser = new Browser();
    const statuses = await repeat(11, async () => {
      const sessionId = await createSession(restaurantId);

      await cartService.addToCart(sessionId, soupId, 1);
      return browser.post(`/orders/${sessionId}`);
    });

    assertLimit(statuses, 10, 201);
  });

  it("allows 60 cart changes and 60 changed details a minute", async () => {
    const browser = new Browser();
    const sessionId = await createSession(restaurantId);
    const details = `/sessions/${sessionId}/customer`;

    assertLimit(await repeat(61, () => browser.send("DELETE", `/cart/${sessionId}`)), 60, 200);
    assertLimit(await repeat(61, () => browser.send("PUT", details, GUEST)), 60, 200);
  });
});

describe("the record of a call", () => {
  it("cannot be written by the website", async () => {
    const sessionId = await createSession(restaurantId);

    for (const event of ["start", "turn", "end"]) {
      const answer = await caller.post(`/analytics/${sessionId}/${event}`, { role: "user" });

      assert.equal(answer.status, 404);
    }
  });
});

describe("the token for a call", () => {
  const readToken = (token: string) =>
    JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());

  it("opens one new room, for a short time and under a name of its own", async () => {
    const sessionId = await createSession(restaurantId);
    const [first, second] = [
      (await askForCall(caller, sessionId)).data,
      (await askForCall(caller, sessionId)).data,
    ];
    const claims = readToken(first.token);

    assert.ok(first.room.startsWith(`${sessionId}_`));
    assert.notEqual(first.room, second.room);
    assert.equal(claims.video.room, first.room);
    assert.ok(claims.exp - claims.nbf <= 15 * 60);
    assert.match(claims.sub, /^caller-/);
    assert.notEqual(claims.sub, readToken(second.token).sub);
  });

  it("is refused while the restaurant is closed", async () => {
    const sessionId = await createSession(restaurantId);

    await Restaurant.updateOne({ _id: restaurantId }, { isOpen: false });
    const { status, message } = await askForCall(caller, sessionId);
    await Restaurant.updateOne({ _id: restaurantId }, { isOpen: true });

    assert.equal(status, 400);
    assert.match(message ?? "", /closed/);
  });

  it("is given ten times in ten minutes to one account, from any address", async () => {
    const sessionId = await createSession(restaurantId);
    const statuses = await repeat(11, (index) => {
      caller.address = `caller-${index}`;
      return askForCall(caller, sessionId);
    });

    assertLimit(statuses, 10, 200);
  });

  it("is given 20 times an hour to one address, and still to others", async () => {
    const sessionId = await createSession(restaurantId);

    assertLimit(await repeat(21, () => callAgain(caller, sessionId)), 20, 200);

    const answer = await callAgain(secondCaller, await createSession(restaurantId));
    assert.equal(answer.status, 200);
  });

  it("is given 100 times an hour to all visitors together", async () => {
    const sessionId = await createSession(restaurantId);

    redisStore.set(TOTAL, { value: "99", expiresAt: Date.now() + 60_000 });

    assert.equal((await askForCall(caller, sessionId)).status, 200);
    assert.equal((await askForCall(caller, sessionId)).status, 429);
  });

  it("does not count towards that total for made-up sessions", async () => {
    await repeat(9, (index) => askForCall(caller, `made-up-${index}`));

    assert.ok(!redisStore.has(TOTAL));
  });
});

describe("whom a limit counts", () => {
  it("counts IPv6 addresses of one connection together", () => {
    assert.equal(networkOf("2001:db8:1:2:aaaa::1"), networkOf("2001:0DB8:1:2::9"));
    assert.notEqual(networkOf("2001:db8:1:3::1"), networkOf("2001:db8:1:2::1"));
    assert.equal(networkOf("2001:db8::"), "2001:db8:0:0");
    assert.equal(networkOf("::1"), "0:0:0:0");
  });

  it("leaves everything else as it is", () => {
    for (const address of ["203.0.113.7", "::ffff:203.0.113.7", "unknown"]) {
      assert.equal(networkOf(address), address);
    }
  });
});
