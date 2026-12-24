import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";

import { userIdOf } from "../middleware/login.middleware.js";
import { visitorAddress } from "../middleware/rate-limit.middleware.js";
import { callService } from "../services/index.js";
import { ApiError } from "../utils/api-error.js";
import { successResponse } from "../utils/api-response.js";

const callSchema = z.strictObject({ sessionId: z.string().max(100) });

/**
 * POST /api/v1/calls  { sessionId }
 */
export const startCallController = async (req: Request, res: Response) => {
  const body = callSchema.safeParse(req.body);

  if (!body.success) throw new ApiError(StatusCodes.BAD_REQUEST, "Invalid request");

  const call = await callService.start({
    sessionId: body.data.sessionId,
    userId: userIdOf(req) as string,
    address: visitorAddress(req),
  });

  successResponse(res, call, "Call ready");
};
