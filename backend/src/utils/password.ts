import { createHash, randomBytes, scrypt, timingSafeEqual } from "crypto";

import { StatusCodes } from "http-status-codes";

import { COMMON_PASSWORD_DIGESTS } from "../data/common-passwords.js";

import { ApiError } from "./api-error.js";

export const MIN_PASSWORD_LENGTH = 8;

/** Long enough for any passphrase; a limit keeps huge inputs from costing CPU time. */
export const MAX_PASSWORD_LENGTH = 128;

/** One of the settings OWASP recommends for scrypt: 16 MiB of memory per password. */
const COST = { N: 2 ** 14, r: 8, p: 5 };
const KEY_BYTES = 32;

const DIGEST_LENGTH = 10;

const commonPasswords = new Set(
  COMMON_PASSWORD_DIGESTS.match(new RegExp(`.{${DIGEST_LENGTH}}`, "g")),
);

/** The same password typed on different keyboards can be encoded differently. */
const normalize = (password: string) => password.normalize("NFKC");

/**
 * Each password takes a lot of CPU time. Only a few are worked on at once, so
 * that a flood of sign-ins cannot stop the menus and orders of everybody else.
 */
const MAX_RUNNING = 2;
const MAX_WAITING = 20;

let running = 0;
const waiting: (() => void)[] = [];

const takeTurn = async () => {
  if (running < MAX_RUNNING) {
    running++;
    return;
  }

  if (waiting.length >= MAX_WAITING) {
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      "Too many people are signing in right now. Please try again in a moment.",
    );
  }

  await new Promise<void>((resolve) => waiting.push(resolve));
};

/** Hands the turn to the next one waiting, if any. */
const endTurn = () => {
  const next = waiting.shift();

  if (next) next();
  else running--;
};

const deriveKey = async (password: string, salt: Buffer, cost: typeof COST) => {
  await takeTurn();

  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(normalize(password), salt, KEY_BYTES, cost, (error, key) =>
        error ? reject(error) : resolve(key),
      );
    });
  } finally {
    endTurn();
  }
};

/** The settings are stored with the hash, so they can be raised later. */
const formatHash = (cost: typeof COST, salt: Buffer, key: Buffer) =>
  ["scrypt", cost.N, cost.r, cost.p, salt.toString("base64"), key.toString("base64")].join("$");

export const hashPassword = async (password: string) => {
  const salt = randomBytes(16);

  return formatHash(COST, salt, await deriveKey(password, salt, COST));
};

export const verifyPassword = async (password: string, stored: string) => {
  const [, N, r, p, salt, key] = stored.split("$");
  const expected = Buffer.from(key, "base64");
  const actual = await deriveKey(password, Buffer.from(salt, "base64"), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });

  return timingSafeEqual(actual, expected);
};

/** Looks like a stored password, but no password matches it. */
const DECOY = formatHash(COST, randomBytes(16), randomBytes(KEY_BYTES));

/**
 * Takes as long as checking a real password. Without it, a fast answer would
 * reveal that no account uses an email address.
 */
export const verifyNothing = async (password: string) => {
  await verifyPassword(password, DECOY);
};

/**
 * Why a new password cannot be used, or undefined when it can.
 */
export const passwordProblem = (password: string, email: string) => {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters for your password`;
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Use at most ${MAX_PASSWORD_LENGTH} characters for your password`;
  }

  const lower = normalize(password).toLowerCase();
  const digest = createHash("sha256").update(lower).digest("hex").slice(0, DIGEST_LENGTH);

  if (commonPasswords.has(digest) || lower === email || lower === email.split("@")[0]) {
    return "That password is too easy to guess. Please choose another one";
  }

  return undefined;
};
