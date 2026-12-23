import { createHash, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { ApiError } from "../utils/api-error.js";

const digest = (value: string) => createHash("sha256").update(value).digest();

let warnedOpen = false;

/**
 * Protects admin-only routes with a shared key sent in `x-admin-key`.
 *
 * - `ADMIN_API_KEY` set: the header must match it.
 * - `ADMIN_API_KEY` unset and NODE_ENV=production: admin routes are refused.
 * - `ADMIN_API_KEY` unset otherwise (local development): routes stay open and
 *   a warning is logged once.
 */
export const requireAdmin = (req: Request, _res: Response, next: NextFunction) => {
  const expected = process.env.ADMIN_API_KEY;

  if (!expected) {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(StatusCodes.SERVICE_UNAVAILABLE, "Admin access is not configured");
    }

    if (!warnedOpen) {
      warnedOpen = true;
      console.warn("[ADMIN] ADMIN_API_KEY is not set: admin routes are OPEN (development only).");
    }

    return next();
  }

  const provided = req.header("x-admin-key");

  if (!provided || !timingSafeEqual(digest(provided), digest(expected))) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, "Admin key required");
  }

  next();
};
