import { Browser, PASSWORD, repeat, signUp, statusesOf } from "./support/browser.js";
import { clearLimits, redisStore } from "./support/redis.js";

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { beforeEach, describe, it } from "node:test";

import { User } from "../src/models/user.model.js";

const DAY = 24 * 60 * 60 * 1000;
const NEW_PASSWORD = "another long one";
const SECRETS = /scrypt|passwordHash|loginVersion|googleSub/;

const account = (email: string, password = PASSWORD) => ({ name: "Asha", email, password });
const signIn = (browser: Browser, email: string, password = PASSWORD) =>
  browser.post("/auth/login", { email, password });

const withCookie = (token: string) => {
  const browser = new Browser();

  browser.cookies.set("login", token);
  return browser;
};

const tokenOf = (browser: Browser) => browser.cookies.get("login") as string;

/** The login as kept in Redis. */
const storedLogin = (browser: Browser) => {
  const key = `login:${createHash("sha256").update(tokenOf(browser)).digest("hex")}`;
  const entry = redisStore.get(key);

  assert.ok(entry, "the login is stored under a hash of the cookie");
  return entry;
};

beforeEach(clearLimits);

describe("creating an account", () => {
  it("signs the visitor in, under an address in one spelling", async () => {
    const browser = new Browser();
    const { status, data, text } = await browser.post(
      "/auth/register",
      account("  New@Example.com "),
    );

    assert.equal(status, 201);
    assert.deepEqual(
      [data.email, data.method, data.isAdmin],
      ["new@example.com", "password", false],
    );
    assert.doesNotMatch(text, SECRETS);
    assert.equal((await browser.user()).email, "new@example.com");
  });

  it("sets a cookie that scripts cannot read", async () => {
    const [cookie] = (await signUp("cookie@example.com")).setCookies.slice(-1);

    assert.match(cookie, /^login=[\w-]{43};/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Path=\//);
    // Not over http, where a browser would refuse it.
    assert.doesNotMatch(cookie, /Secure/);
  });

  it("stores neither the password nor the cookie", async () => {
    const browser = await signUp("stored@example.com");
    const query = { email: "stored@example.com" };
    const user = await User.findOne(query).select("+passwordHash").lean();

    assert.match(user?.passwordHash ?? "", /^scrypt\$16384\$8\$5\$/);
    assert.ok(!JSON.stringify(user).includes(PASSWORD));
    assert.equal((await User.findOne(query).lean())?.passwordHash, undefined);
    assert.ok(![...redisStore.keys()].some((key) => key.includes(tokenOf(browser))));
  });

  it("works once per address, also when three try at once", async () => {
    const attempts = await Promise.all(
      [1, 2, 3].map(() => new Browser().post("/auth/register", account("race@example.com"))),
    );

    assert.deepEqual(statusesOf(attempts).sort(), [201, 409, 409]);

    const { status, message } = await new Browser().post(
      "/auth/register",
      account("RACE@example.com"),
    );
    assert.equal(status, 409);
    assert.match(message ?? "", /already has an account/);
  });

  it("explains what is wrong with the details, and stores nothing", async () => {
    const refused: [body: unknown, message: RegExp][] = [
      [account("bad@example.com", "short"), /at least 8/],
      [account("bad@example.com", "a".repeat(129)), /at most 128/],
      [account("bad@example.com", "password123"), /too easy/],
      [account("bad@example.com", "PassWord123"), /too easy/],
      [account("bad.address@example.com", "bad.address@example.com"), /too easy/],
      [account("bad.address@example.com", "bad.address"), /too easy/],
      [account("not-an-email"), /valid email/],
      [{ ...account("bad@example.com"), name: "  " }, /name/],
      [{ ...account("bad@example.com"), isAdmin: true }, /Invalid request/],
      [{ ...account("bad@example.com"), googleSub: "1" }, /Invalid request/],
      [{ ...account(""), email: { $ne: null } }, /./],
      [[], /./],
    ];

    for (const [body, expected] of refused) {
      clearLimits();
      const { status, message } = await new Browser().post("/auth/register", body);

      assert.equal(status, 400, JSON.stringify(body));
      assert.match(message ?? "", expected);
    }

    assert.equal(await User.countDocuments({ email: /^bad/ }), 0);
  });

  it("is limited to ten accounts an hour from one address", async () => {
    const browser = new Browser();
    const statuses = await repeat(11, (index) =>
      browser.post("/auth/register", account(`bulk${index}@example.com`)),
    );

    assert.deepEqual(statuses, [...Array(10).fill(201), 429]);
  });
});

describe("signing in with a password", async () => {
  const email = "owner@example.com";
  await signUp(email);

  it("works in any spelling of the address", async () => {
    const browser = new Browser();

    assert.equal((await signIn(browser, "Owner@Example.com")).status, 200);
    assert.equal((await browser.user()).email, email);
  });

  it("does not tell whether an address has an account", async () => {
    const wrongPassword = await signIn(new Browser(), email, "wrong password");
    const unknownAddress = await signIn(new Browser(), "nobody@example.com", "wrong password");

    assert.equal(wrongPassword.status, 401);
    assert.equal(wrongPassword.headers.getSetCookie().length, 0);
    assert.equal(unknownAddress.text, wrongPassword.text);
  });

  it("takes about as long for an unknown address", async () => {
    const measure = async (address: string) => {
      const start = performance.now();

      for (let count = 0; count < 5; count++) await signIn(new Browser(), address, "wrong");
      return performance.now() - start;
    };

    await measure("nobody@example.com");
    const ratio = (await measure(email)) / (await measure("nobody@example.com"));

    assert.ok(ratio > 0.5 && ratio < 2, `known / unknown = ${ratio}`);
  });

  it("refuses database queries in place of text", async () => {
    const browser = new Browser();
    const send = (body: object) => browser.post("/auth/login", body);

    assert.equal((await send({ email: { $gt: "" }, password: "x" })).status, 400);
    assert.equal((await send({ email, password: { $ne: 1 } })).status, 400);
  });

  it("allows ten guesses for one address, and does not lock out the owner", async () => {
    const guesser = new Browser();
    const guesses = await repeat(11, (index) => signIn(guesser, email, `guess ${index}`));

    assert.deepEqual(guesses, [...Array(10).fill(401), 429]);
    assert.equal((await signIn(guesser, email)).status, 429);
    assert.equal((await signIn(new Browser(), email)).status, 200);
  });

  it("checks no more than ten guesses that arrive together", async () => {
    const guesser = new Browser();
    const answers = await Promise.all(
      Array.from({ length: 25 }, (_, index) => signIn(guesser, email, `guess ${index}`)),
    );

    assert.equal(statusesOf(answers).filter((status) => status === 401).length, 10);
  });

  it("allows 30 guesses from one visitor for all addresses together", async () => {
    const guesser = new Browser();
    const guesses = await repeat(31, (index) => signIn(guesser, `user${index}@example.com`));

    assert.deepEqual(guesses, [...Array(30).fill(401), 429]);
  });

  it("works on 22 passwords, turns more away, and then goes on", async () => {
    const flood = await Promise.all(
      Array.from({ length: 40 }, (_, index) => signIn(new Browser(), `flood${index}@example.com`)),
    );
    const statuses = statusesOf(flood);

    assert.equal(statuses.filter((status) => status === 401).length, 22);
    assert.equal(statuses.filter((status) => status === 503).length, 18);
    assert.equal((await signIn(new Browser(), email)).status, 200);
  });
});

describe("a login", () => {
  it("ends when the visitor signs out, also for a copied cookie", async () => {
    const browser = await signUp("sign-out@example.com");
    const copy = withCookie(tokenOf(browser));

    await browser.post("/auth/logout");

    assert.equal(browser.cookies.size, 0);
    assert.equal(await copy.user(), null);
  });

  it("is replaced by the next one", async () => {
    const browser = await signUp("replaced@example.com");
    const earlier = withCookie(tokenOf(browser));

    await signIn(browser, "replaced@example.com");

    assert.ok(await browser.user());
    assert.equal(await earlier.user(), null);
  });

  it("lasts a week longer with each use", async () => {
    const browser = await signUp("week@example.com");
    const login = storedLogin(browser);

    login.expiresAt = Date.now() + 1000;
    await browser.user();

    assert.ok(login.expiresAt > Date.now() + 6.9 * DAY);
  });

  it("ends after 30 days in any case", async () => {
    const browser = await signUp("month@example.com");
    const login = storedLogin(browser);

    login.value = JSON.stringify({
      ...JSON.parse(login.value),
      createdAt: Date.now() - 31 * DAY,
    });

    assert.equal(await browser.user(), null);
    assert.equal(browser.cookies.size, 0);
  });

  it("does not come from a made-up cookie", async () => {
    for (const token of ["x", "%00", "../login", "a".repeat(5000)]) {
      assert.equal(await withCookie(token).user(), null);
    }
  });
});

describe("changing the password", () => {
  const change = (browser: Browser, currentPassword: string, newPassword = NEW_PASSWORD) =>
    browser.post("/auth/password", { currentPassword, newPassword });

  it("needs a login, the current password and a good new one", async () => {
    const browser = await signUp("careful@example.com");

    assert.equal((await change(new Browser(), PASSWORD)).status, 401);
    assert.match((await change(browser, "wrong one")).message ?? "", /current password/);
    assert.match((await change(browser, PASSWORD, "12345678")).message ?? "", /too easy/);
    assert.ok(await browser.user());
  });

  it("signs out every other device, and only the new password works", async () => {
    const email = "changed@example.com";
    const [browser, other] = [await signUp(email), new Browser()];

    await signIn(other, email);
    assert.equal((await change(browser, PASSWORD)).status, 200);

    assert.ok(await browser.user());
    assert.equal(await other.user(), null);
    assert.equal((await signIn(new Browser(), email)).status, 401);
    assert.equal((await signIn(new Browser(), email, NEW_PASSWORD)).status, 200);
  });

  it("counts wrong current passwords as guesses", async () => {
    const browser = await signUp("guessed@example.com");
    const guesses = await repeat(11, (index) => change(browser, `guess ${index}`));

    assert.deepEqual(guesses, [...Array(10).fill(400), 429]);
    assert.equal((await signIn(browser, "guessed@example.com")).status, 429);
  });

  it("leaves no login behind that was made with the old password meanwhile", async () => {
    for (let count = 0; count < 14; count++) {
      clearLimits();
      const email = `meanwhile${count}@example.com`;
      const [owner, intruder] = [await signUp(email), new Browser()];
      const changing = change(owner, PASSWORD);

      await new Promise((resolve) => setTimeout(resolve, count * 25));
      await signIn(intruder, email);

      assert.equal((await changing).status, 200);
      assert.equal(await intruder.user(), null, `sign-in ${count * 25} ms after the change began`);
    }
  });
});
