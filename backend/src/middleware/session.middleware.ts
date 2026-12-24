import type { NextFunction, Request, Response } from "express";

import { sessionService } from "../services/index.js";

import { userIdOf } from "./login.middleware.js";
import { isReadRequest } from "./origin.middleware.js";

/**
 * Lets a request through only when its session exists and is open to this visitor: a session
 * that belongs to an account can be used by that account alone. A guest's session joins the
 * account with the first change made while signed in.
 */
export const requireSessionAccess = async (req: Request, _res: Response, next: NextFunction) => {
  const sessionId = req.params.sessionId as string;

  if (isReadRequest(req)) await sessionService.assertAccess(sessionId, userIdOf(req));
  else await sessionService.joinAccount(sessionId, userIdOf(req));

  next();
};
