import { Router } from "express";
import type { NextFunction, Request, Response } from "express";

import { getSessionScope, orderController } from "../controllers/order.controller.js";
import { requireAdmin } from "../middleware/admin.middleware.js";

const router = Router();

/**
 * Reading a single session's orders is public (the session id is the caller's
 * secret); reading any other order requires the admin key.
 */
const sessionScopedOrAdmin = (req: Request, res: Response, next: NextFunction) =>
  getSessionScope(req) ? next() : requireAdmin(req, res, next);

// POST /api/v1/orders/:sessionId
router.post("/:sessionId", orderController.placeOrder);

// GET /api/v1/orders
router.get("/", sessionScopedOrAdmin, orderController.getOrders);

// GET /api/v1/orders/:id
router.get("/:id", sessionScopedOrAdmin, orderController.getOrder);

// PATCH /api/v1/orders/:id/status
router.patch("/:id/status", requireAdmin, orderController.updateOrderStatus);

export default router;
