import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { analyticsService } from "../services/index.js";
import { ApiError } from "../utils/api-error.js";
import { successResponse } from "../utils/api-response.js";

export const startAnalyticsController = async (req: Request, res: Response) => {
  await analyticsService.startSession(req.params.sessionId as string);

  successResponse(res, null, "Analytics session started");
};

export const recordTurnController = async (req: Request, res: Response) => {
  const { role, text } = req.body ?? {};

  if (role !== "user" && role !== "assistant") {
    throw new ApiError(StatusCodes.BAD_REQUEST, "role must be user or assistant");
  }

  await analyticsService.recordTurn(
    req.params.sessionId as string,
    role,
    typeof text === "string" ? text : undefined,
  );

  successResponse(res, null, "Turn recorded");
};

export const endAnalyticsController = async (req: Request, res: Response) => {
  await analyticsService.endSession(
    req.params.sessionId as string,
    req.body?.status === "failed" ? "failed" : "completed",
  );

  successResponse(res, null, "Analytics session ended");
};

export const getAnalyticsSummaryController = async (_req: Request, res: Response) => {
  successResponse(res, await analyticsService.getSummary(), "Analytics summary");
};

export const getAllAnalyticsController = async (_req: Request, res: Response) => {
  successResponse(res, await analyticsService.getAllAnalytics(), "Analytics sessions");
};

export const getSessionAnalyticsController = async (req: Request, res: Response) => {
  successResponse(
    res,
    await analyticsService.getAnalytics(req.params.sessionId as string),
    "Analytics session",
  );
};
