import "./environment.js";

import { redisClient } from "../../src/config/redis.js";

interface Entry {
  value: string;
  /** Moment of expiry in milliseconds, or 0 for never. */
  expiresAt: number;
}

interface SetOptions {
  NX?: boolean;
  EX?: number;
  PX?: number;
}

/** Everything the app keeps in Redis, for tests to look at and change. */
export const redisStore = new Map<string, Entry>();

let areLimitsOn = true;

export const turnLimitsOff = () => {
  areLimitsOn = false;
};

/** Makes every visitor and account start counting from zero. */
export const clearLimits = () => {
  for (const key of redisStore.keys()) if (key.startsWith("rate:")) redisStore.delete(key);
};

const LIMIT_KEY = /^rate:/;

const expiryOf = (seconds?: number, milliseconds = (seconds ?? 0) * 1000) =>
  milliseconds ? Date.now() + milliseconds : 0;

const entryOf = (key: string) => {
  const entry = redisStore.get(key);

  if (entry?.expiresAt && entry.expiresAt <= Date.now()) redisStore.delete(key);

  return redisStore.get(key);
};

/** Answers take a moment, and not always the same, so that races really happen. */
const delay = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 3));

/** Does what the app's two scripts do: count towards a limit, and release a lock. */
const runScript = (key: string, argument: string) => {
  if (LIMIT_KEY.test(key)) {
    if (!areLimitsOn) return 1;

    const count = Number(entryOf(key)?.value ?? 0) + 1;
    const expiresAt = entryOf(key)?.expiresAt || expiryOf(Number(argument));

    redisStore.set(key, { value: String(count), expiresAt });
    return count;
  }

  return entryOf(key)?.value === argument && redisStore.delete(key) ? 1 : 0;
};

/** Stands in for the server: the commands the app uses, kept in memory. */
Object.assign(redisClient, {
  set: async (
    key: string,
    value: string,
    { NX: onlyNew, EX: seconds, PX: milliseconds }: SetOptions = {},
  ) => {
    await delay();
    if (onlyNew && entryOf(key)) return null;

    redisStore.set(key, { value, expiresAt: expiryOf(seconds, milliseconds) });
    return "OK";
  },

  get: async (key: string) => {
    await delay();
    return entryOf(key)?.value ?? null;
  },

  getEx: async (key: string, { EX: seconds }: SetOptions) => {
    await delay();
    const entry = entryOf(key);

    if (entry) entry.expiresAt = expiryOf(seconds);
    return entry?.value ?? null;
  },

  del: async (key: string) => {
    await delay();
    return redisStore.delete(key) ? 1 : 0;
  },

  eval: async (_script: string, options: { keys: string[]; arguments: string[] }) => {
    await delay();
    return runScript(options.keys[0], options.arguments[0]);
  },
});
