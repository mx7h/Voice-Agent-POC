import { Router } from "express";

import restaurantRoutes from "./restaurant.routes.js";
import cartRoutes from "./cart.routes.js";
import orderRoutes from "./order.routes.js";
import analyticsRoutes from "./analytics.routes.js";
import sessionRoutes from "./session.routes.js";
import callRoutes from "./call.routes.js";
import authRoutes from "./auth.routes.js";
import meRoutes from "./me.routes.js";

const router = Router();

router.use("/restaurants", restaurantRoutes);
router.use("/cart", cartRoutes);
router.use("/orders", orderRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/sessions", sessionRoutes);
router.use("/calls", callRoutes);
router.use("/auth", authRoutes);
router.use("/me", meRoutes);

export default router;
