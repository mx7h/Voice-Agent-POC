import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { redisClient } from "../config/redis.js";
import { ApiError } from "../utils/api-error.js";

interface RateLimitOptions {
  name: string;
  limit: number;
  windowSeconds: number;
  key: (req: Request) => string;
}

/**
 * Visitor address. Behind Cloudflare (which fronts Render) the socket address
 * is a proxy shared by many visitors, so its client header is preferred.
 */
export const ipKey = (req: Request) => req.header("cf-connecting-ip") ?? req.ip ?? "unknown";

/**
 * Fixed-window request limit, counted in Redis so it holds across restarts and
 * instances.
 */
export const rateLimit =
  ({ name, limit, windowSeconds, key }: RateLimitOptions) =>
  async (req: Request, _res: Response, next: NextFunction) => {
    const redisKey = `rate:${name}:${key(req)}`;

    // Creating the counter together with its expiry means it can never get stuck without one.
    await redisClient.set(redisKey, "0", { NX: true, EX: windowSeconds });

    const count = await redisClient.incr(redisKey);

    if (count > limit) {
      throw new ApiError(
        StatusCodes.TOO_MANY_REQUESTS,
        "Too many requests. Please wait a few minutes and try again.",
      );
    }

    next();
  };
