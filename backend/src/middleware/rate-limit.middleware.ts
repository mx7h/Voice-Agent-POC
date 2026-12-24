import type { NextFunction, Request, Response } from "express";

import { networkOf } from "../utils/network.js";
import { useLimit, type RequestLimit } from "../utils/request-limit.js";

import { userIdOf } from "./login.middleware.js";

/**
 * Visitor address. Behind Cloudflare (which fronts Render) the socket address
 * is a proxy shared by many visitors, so its client header is preferred.
 */
export const visitorAddress = (req: Request) =>
  networkOf(req.header("cf-connecting-ip") ?? req.ip ?? "unknown");

/**
 * Limits how often one account may call a route. Goes after `requireLogin`.
 */
export const limitPerUser =
  (limit: RequestLimit) => async (req: Request, _res: Response, next: NextFunction) => {
    await useLimit(limit, userIdOf(req) as string);

    next();
  };

/**
 * Limits how often one visitor may call a route.
 */
export const limitPerVisitor =
  (limit: RequestLimit) => async (req: Request, _res: Response, next: NextFunction) => {
    await useLimit(limit, visitorAddress(req));

    next();
  };
