import type { NextFunction, Request, Response } from "express";

import { useLimit, type RequestLimit } from "../utils/request-limit.js";

/**
 * Visitor address. Behind Cloudflare (which fronts Render) the socket address
 * is a proxy shared by many visitors, so its client header is preferred.
 */
export const visitorAddress = (req: Request) =>
  req.header("cf-connecting-ip") ?? req.ip ?? "unknown";

/**
 * Limits how often one visitor may call a route.
 */
export const limitPerVisitor =
  (limit: RequestLimit) => async (req: Request, _res: Response, next: NextFunction) => {
    await useLimit(limit, visitorAddress(req));

    next();
  };
