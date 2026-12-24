import { Router } from "express";

import { orderController } from "../controllers/order.controller.js";
import { requireLogin } from "../middleware/login.middleware.js";

const router = Router();

router.use(requireLogin());

// GET /api/v1/me/orders
router.get("/orders", orderController.getMyOrders);

// POST /api/v1/me/orders/claim
router.post("/orders/claim", orderController.claimGuestOrders);

// GET /api/v1/me/orders/:id
router.get("/orders/:id", orderController.getMyOrder);

export default router;
