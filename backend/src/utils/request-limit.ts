import { StatusCodes } from "http-status-codes";

import { redisClient } from "../config/redis.js";

import { ApiError } from "./api-error.js";

export const MINUTE = 60;
export const HOUR = 60 * MINUTE;

export interface RequestLimit {
  name: string;
  limit: number;
  windowSeconds: number;
}

/**
 * Counting and setting the expiry happen in one step: a counter without an
 * expiry would block its visitors for good.
 */
const COUNT_SCRIPT = `
local count = redis.call("incr", KEYS[1])
if redis.call("ttl", KEYS[1]) < 0 then
  redis.call("expire", KEYS[1], ARGV[1])
end
return count
`;

const redisKey = (name: string, key: string) => `rate:${name}:${key}`;

const tooManyRequests = () =>
  new ApiError(
    StatusCodes.TOO_MANY_REQUESTS,
    "Too many requests. Please wait a few minutes and try again.",
  );

/**
 * Counts one use in a fixed window and throws a 429 when the limit is passed.
 * Counters live in Redis, so they hold across restarts and instances.
 */
export const useLimit = async ({ name, limit, windowSeconds }: RequestLimit, key: string) => {
  const count = await redisClient.eval(COUNT_SCRIPT, {
    keys: [redisKey(name, key)],
    arguments: [String(windowSeconds)],
  });

  if (Number(count) > limit) throw tooManyRequests();
};

/**
 * Throws a 429 when the limit has been used up, without counting.
 */
export const checkLimit = async ({ name, limit }: RequestLimit, key: string) => {
  if (Number(await redisClient.get(redisKey(name, key))) >= limit) throw tooManyRequests();
};
