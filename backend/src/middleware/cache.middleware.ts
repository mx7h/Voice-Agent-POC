import type { NextFunction, Request, Response } from "express";

/**
 * Answers depend on who is asking. The API can be reached through the website's
 * own address, which is served by a cache, so nothing may be stored on the way.
 */
export const noStore = (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Cache-Control", "no-store");

  next();
};
