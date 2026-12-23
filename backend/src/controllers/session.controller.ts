import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { sessionService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

export class SessionController {
  /**
   * POST /api/v1/sessions
   */
  createSession = async (_req: Request, res: Response) => {
    const session = await sessionService.createSession();

    successResponse(res, session, "Session created successfully", StatusCodes.CREATED);
  };

  /**
   * GET /api/v1/sessions/:sessionId
   */
  getSession = async (req: Request, res: Response) => {
    const session = await sessionService.getSession(req.params.sessionId as string);

    successResponse(res, session, "Session fetched successfully");
  };

  /**
   * DELETE /api/v1/sessions/:sessionId
   */
  deleteSession = async (req: Request, res: Response) => {
    await sessionService.deleteSession(req.params.sessionId as string);

    successResponse(res, null, "Session deleted successfully");
  };
}

export const sessionController = new SessionController();
