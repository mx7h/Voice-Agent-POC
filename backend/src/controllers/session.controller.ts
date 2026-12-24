import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { userIdOf } from "../middleware/login.middleware.js";
import { authService } from "../services/auth.service.js";
import { sessionService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

export class SessionController {
  /**
   * POST /api/v1/sessions  { restaurantId }
   */
  createSession = async (req: Request, res: Response) => {
    const session = await sessionService.createSession(req.body?.restaurantId, userIdOf(req));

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
   * PUT /api/v1/sessions/:sessionId/customer  { name, phone }
   */
  setCustomer = async (req: Request, res: Response) => {
    const customer = await sessionService.setCustomer(
      req.params.sessionId as string,
      req.body ?? {},
    );

    if (req.login) await authService.rememberContact(req.login.user, customer);

    successResponse(res, customer, "Customer details saved successfully");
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
