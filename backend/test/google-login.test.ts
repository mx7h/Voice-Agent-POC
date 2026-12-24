import { Browser, PASSWORD, repeat, signUp, statusesOf } from "./support/browser.js";
import { googleToken, strangerKey } from "./support/google.js";
import { clearLimits } from "./support/redis.js";

import assert from "node:assert/strict";
import { beforeEach, describe, it, mock } from "node:test";

import { User } from "../src/models/user.model.js";
import { userRepository } from "../src/repositories/index.js";

interface Options {
  browser?: Browser;
  password?: string;
  startFresh?: boolean;
}

/** Continues with the Google account of this id and address. */
const google = async (
  sub: string,
  email: string,
  { browser = new Browser(), ...options }: Options = {},
  claims: object = {},
) => {
  const credential = googleToken({ sub, email, ...claims });
  const answer = await browser.post("/auth/google", { credential, ...options });

  return { ...answer, browser };
};

const passwordSignIn = async (email: string, password = PASSWORD) =>
  (await new Browser().post("/auth/login", { email, password })).status;

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

beforeEach(clearLimits);

describe("continuing with Google", () => {
  it("creates an account, and finds it again when the address has changed", async () => {
    const claims = { name: "Gina", picture: "https://lh3.googleusercontent.com/a" };
    const first = await google("gina", "Gina@gmail.com", {}, claims);
    const later = await google("gina", "gina.new@gmail.com");

    assert.deepEqual(
      [first.data.email, first.data.name, first.data.picture, first.data.method],
      ["gina@gmail.com", claims.name, claims.picture, "google"],
    );
    assert.equal(first.data.isAdmin, false);
    assert.equal(later.data.id, first.data.id);
    assert.equal(later.data.email, "gina.new@gmail.com");
  });

  it("refuses every token that Google did not make for this visitor and app", async () => {
    const claims = { sub: "victim", email: "victim@gmail.com" };
    const now = Math.floor(Date.now() / 1000);
    const [header, , signature] = googleToken(claims).split(".");
    const [, payload] = googleToken({ ...claims, email: "boss@gmail.com" }).split(".");

    const tokens = {
      "signed by somebody else": googleToken(claims, { key: strangerKey }),
      "without a signature": googleToken(claims, { algorithm: "none" }),
      "changed afterwards": `${header}.${payload}.${signature}`,
      "for another app": googleToken({ ...claims, aud: "other-app" }),
      "from somebody else": googleToken({ ...claims, iss: "https://evil.example" }),
      expired: googleToken({ ...claims, iat: now - 9000, exp: now - 5000 }),
      "with an unchecked address": googleToken({ ...claims, email_verified: false }),
      "without an address": googleToken({ ...claims, email: undefined }),
      "that is none": "abc",
    };

    for (const [name, credential] of Object.entries(tokens)) {
      const browser = new Browser();

      assert.equal((await browser.post("/auth/google", { credential })).status, 401, name);
      assert.equal(browser.cookies.size, 0, name);
    }
  });

  it("is switched off without a client id", async () => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const browser = new Browser();

    assert.equal((await browser.get("/auth/me")).data.googleClientId, clientId);

    delete process.env.GOOGLE_CLIENT_ID;
    const { status } = await browser.post("/auth/google", { credential: "abc" });
    const { data } = await browser.get("/auth/me");
    process.env.GOOGLE_CLIENT_ID = clientId;

    assert.equal(status, 503);
    assert.equal(data.googleClientId, null);
  });

  it("creates one account, with its address, when two first logins arrive together", async () => {
    // Slower at times, so that the two overtake each other in many ways.
    const find = userRepository.getByEmailWithPassword;
    const slowed = mock.method(userRepository, "getByEmailWithPassword", async (email: string) => {
      await wait(Math.random() * 15);
      return find.call(userRepository, email);
    });

    for (let count = 0; count < 40; count++) {
      clearLimits();
      const [sub, email] = [`twice-${count}`, `twice${count}@gmail.com`];
      const logins = await Promise.all([
        google(sub, email),
        wait(Math.random() * 20).then(() => google(sub, email)),
      ]);
      const accounts = await User.find({ googleSub: sub }).lean();

      assert.deepEqual(
        accounts.map((user) => user.email),
        [email],
      );
      for (const { browser } of logins) assert.ok(await browser.user());
    }

    slowed.mock.restore();
  });
});

describe("Google and a password account with the same address", () => {
  it("asks for the password before connecting them", async () => {
    await signUp("meera@gmail.com");
    const asked = await google("meera", "meera@gmail.com");

    assert.deepEqual(
      [asked.status, asked.code, asked.details],
      [409, "password_required", { canStartFresh: true }],
    );
    assert.equal(asked.browser.cookies.size, 0);
    assert.equal((await google("meera", "meera@gmail.com", { password: "wrong" })).status, 401);
  });

  it("then only opens with Google, whoever created it", async () => {
    const creator = await signUp("shared@gmail.com");
    const connected = await google("shared", "shared@gmail.com", { password: PASSWORD });

    assert.equal(connected.status, 200);
    assert.equal(connected.data.id, (await google("shared", "shared@gmail.com")).data.id);
    assert.equal(await creator.user(), null);
    assert.equal(await passwordSignIn("shared@gmail.com"), 401);

    const user = await User.findOne({ googleSub: "shared" }).select("+passwordHash").lean();
    assert.equal(user?.passwordHash, undefined);
  });

  it("counts wrong passwords as guesses", async () => {
    await signUp("guessed@gmail.com");
    const browser = new Browser();
    const guesses = await repeat(11, (index) =>
      google("guessed", "guessed@gmail.com", { browser, password: `guess ${index}` }),
    );

    assert.deepEqual(guesses, [...Array(10).fill(401), 429]);
  });

  it("lets the owner of a Gmail address leave the other account behind", async () => {
    const squatter = await signUp("squatted@gmail.com");
    const owner = await google("owner", "squatted@gmail.com", { startFresh: true });

    assert.equal(owner.status, 200);
    assert.equal(await squatter.user(), null);
    assert.equal(await passwordSignIn("squatted@gmail.com"), 401);
  });

  it("does so for other addresses only when Google runs them", async () => {
    await signUp("staff@company.com");
    const outside = await google("staff", "staff@company.com", { startFresh: true });

    assert.deepEqual([outside.status, outside.details], [409, { canStartFresh: false }]);

    const workspace = await google(
      "staff",
      "staff@company.com",
      { startFresh: true },
      { hd: "company.com" },
    );
    assert.equal(workspace.status, 200);
  });

  it("never does both when connecting and changing the password meet", async () => {
    for (let count = 0; count < 6; count++) {
      clearLimits();
      const email = `meet${count}@gmail.com`;
      const owner = await signUp(email);
      const answers = await Promise.all([
        owner.post("/auth/password", {
          currentPassword: PASSWORD,
          newPassword: "changed at the same time",
        }),
        google(`meet-${count}`, email, { password: PASSWORD }),
      ]);
      const user = await User.findOne({ email }).select("+passwordHash").lean();

      assert.notDeepEqual(statusesOf(answers), [200, 200]);
      assert.ok(!(user?.googleSub && user.passwordHash));
    }
  });

  it("answers properly when registering and Google meet", async () => {
    for (let count = 0; count < 12; count++) {
      clearLimits();
      const email = `register${count}@gmail.com`;
      const answers = await Promise.all([
        new Browser().post("/auth/register", { name: "Asha", email, password: PASSWORD }),
        wait(count * 20).then(() => google(`register-${count}`, email)),
      ]);

      for (const status of statusesOf(answers)) assert.ok([200, 201, 409].includes(status));
    }
  });
});

describe("a Google address that belongs to another account here", () => {
  it("is taken over from a password account, with the admin rights it carries", async () => {
    await google("mover", "before@gmail.com");
    const squatter = await signUp("second@gmail.com");
    const moved = await google("mover", "second@gmail.com");

    assert.deepEqual([moved.data.email, moved.data.isAdmin], ["second@gmail.com", true]);
    assert.equal(await squatter.user(), null);
    assert.equal(await passwordSignIn("second@gmail.com"), 401);
  });

  it("stays where it is when Google does not run it", async () => {
    await signUp("taken@other.org");
    await google("outsider", "outsider@other.org");
    const { status, data } = await google("outsider", "taken@other.org");

    assert.deepEqual([status, data.email], [200, "outsider@other.org"]);
    assert.equal(await passwordSignIn("taken@other.org"), 200);
  });

  it("is not taken from another Google account either, unless Google runs it", async () => {
    const holder = await google("holder", "desk@other.org");
    const newcomer = await google("newcomer", "desk@other.org", { startFresh: true });

    assert.equal(newcomer.status, 409);
    assert.equal(newcomer.browser.cookies.size, 0);
    assert.equal((await holder.browser.user()).email, "desk@other.org");

    const { status } = await google("newcomer", "desk@other.org", {}, { hd: "other.org" });
    assert.equal(status, 200);
    assert.equal(await holder.browser.user(), null);
  });
});
