import type { NextFunction, Request, Response } from "express";

import { sessionService } from "../services/index.js";

/**
 * Refuses requests for a session that does not exist, before anything is stored for it.
 */
export const requireSession = async (req: Request, _res: Response, next: NextFunction) => {
  await sessionService.getSession(req.params.sessionId as string);

  next();
};
