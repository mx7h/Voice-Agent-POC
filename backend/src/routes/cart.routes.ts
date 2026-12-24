import { Router } from "express";

import { cartController } from "../controllers/cart.controller.js";
import { limitPerVisitor } from "../middleware/rate-limit.middleware.js";
import { requireSessionAccess } from "../middleware/session.middleware.js";
import { MINUTE } from "../utils/request-limit.js";

const router = Router();

router.use("/:sessionId", requireSessionAccess);

const limitChanges = limitPerVisitor({ name: "cart", limit: 60, windowSeconds: MINUTE });

// GET /api/v1/cart/:sessionId
router.get("/:sessionId", cartController.getCart);

// POST /api/v1/cart/:sessionId/items
router.post("/:sessionId/items", limitChanges, cartController.addToCart);

// DELETE /api/v1/cart/:sessionId/items/:cartItemId
router.delete("/:sessionId/items/:cartItemId", limitChanges, cartController.removeFromCart);

// DELETE /api/v1/cart/:sessionId
router.delete("/:sessionId", limitChanges, cartController.clearCart);

export default router;
