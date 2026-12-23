import type { Request, Response } from "express";

import { successResponse } from "../utils/api-response.js";

export const healthCheck = (_req: Request, res: Response): void => {
  successResponse(res, { status: "OK", message: "Server is running" }, "Healthy");
};
