import type { Response } from "express";
import { StatusCodes } from "http-status-codes";

/**
 * Every successful API response goes through here so the body shape
 * `{ success, message, data }` is defined in exactly one place.
 */
export const successResponse = (
  res: Response,
  data: unknown,
  message = "Success",
  statusCode: number = StatusCodes.OK,
) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};
