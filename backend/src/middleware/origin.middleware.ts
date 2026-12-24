import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { ApiError } from "../utils/api-error.js";
import { getClientUrl } from "../utils/client-url.js";

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Requests that only read. Another website can open such an address in a
 * visitor's browser, cookie included, so they must not change anything.
 */
export const isReadRequest = (req: Request) => READ_METHODS.has(req.method);

/**
 * Refuses changes that another website sends from a visitor's browser, where the
 * login cookie might come along. Browsers always name the sending website in
 * `Origin`; programs that send none have no visitor's cookie to abuse.
 */
export const requireOwnOrigin = (req: Request, _res: Response, next: NextFunction) => {
  const origin = req.header("origin");

  if (!isReadRequest(req) && origin && origin !== getClientUrl()) {
    throw new ApiError(StatusCodes.FORBIDDEN, "This website may not use the API");
  }

  next();
};
