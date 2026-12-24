import { createHash, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { isAdmin } from "../services/auth.service.js";
import { ApiError } from "../utils/api-error.js";
import { checkLimit, MINUTE, useLimit } from "../utils/request-limit.js";

import { visitorAddress } from "./rate-limit.middleware.js";

const WRONG_KEYS = { name: "admin-wrong-key", limit: 10, windowSeconds: 15 * MINUTE };

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Protects admin-only routes. An admin is signed in with a Google account listed in
 * `ADMIN_EMAILS`.
 *
 * Until every admin uses that, the shared key in `x-admin-key` works too, if
 * `ADMIN_API_KEY` is set. A visitor who keeps sending wrong keys is locked out for a while.
 */
export const requireAdmin = async (req: Request, _res: Response, next: NextFunction) => {
  if (req.login && isAdmin(req.login)) return next();

  const expected = process.env.ADMIN_API_KEY;

  if (!expected) {
    throw new ApiError(StatusCodes.SERVICE_UNAVAILABLE, "Admin access is not configured");
  }

  const provided = req.header("x-admin-key");

  if (!provided) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, "Admin key required");
  }

  const visitor = visitorAddress(req);

  await checkLimit(WRONG_KEYS, visitor);

  if (!timingSafeEqual(digest(provided), digest(expected))) {
    await useLimit(WRONG_KEYS, visitor);

    throw new ApiError(StatusCodes.UNAUTHORIZED, "Admin key required");
  }

  next();
};
