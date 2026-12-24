import type { Request, Response, NextFunction } from "express";
import { StatusCodes } from "http-status-codes";

import { ApiError } from "../utils/api-error.js";

/**
 * Express reports requests it cannot read (broken JSON, a body that is too
 * large, a malformed address) as errors that carry a 4xx status.
 */
const unreadableRequestStatus = (err: Error) => {
  const { status } = err as { status?: unknown };

  return typeof status === "number" && status >= 400 && status < 500 ? status : undefined;
};

export const errorMiddleware = (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.code ? { code: err.code, details: err.details } : {}),
    });
  }

  const status = unreadableRequestStatus(err);

  if (status) {
    return res.status(status).json({
      success: false,
      message:
        status === StatusCodes.REQUEST_TOO_LONG ? "The request is too large" : "Invalid request",
    });
  }

  console.error(err);

  return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
    success: false,
    message: "Internal Server Error",
  });
};
