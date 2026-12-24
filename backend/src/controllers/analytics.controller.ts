import type { Request, Response } from "express";

import { analyticsService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

export const getAnalyticsSummaryController = async (_req: Request, res: Response) => {
  successResponse(res, await analyticsService.getSummary(), "Analytics summary");
};

export const getAllAnalyticsController = async (_req: Request, res: Response) => {
  successResponse(res, await analyticsService.getAllAnalytics(), "Analytics sessions");
};

export const getCallAnalyticsController = async (req: Request, res: Response) => {
  successResponse(
    res,
    await analyticsService.getAnalytics(req.params.callId as string),
    "Analytics session",
  );
};
