import type { Request, Response } from "express";

import { liveKitService } from "../services/livekit.service.js";
import { successResponse } from "../utils/api-response.js";

export class LiveKitController {
  /**
   * POST /api/v1/livekit/token/:sessionId
   */
  createToken = async (req: Request, res: Response) => {
    const data = await liveKitService.createToken(req.params.sessionId as string);

    successResponse(res, data, "Token created successfully");
  };
}

export const liveKitController = new LiveKitController();
