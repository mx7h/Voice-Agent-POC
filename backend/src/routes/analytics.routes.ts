import { Router } from "express";

import {
  getAllAnalyticsController,
  getAnalyticsSummaryController,
  getCallAnalyticsController,
} from "../controllers/analytics.controller.js";
import { requireAdmin } from "../middleware/admin.middleware.js";

const router = Router();

// Reading analytics exposes what callers said.
router.get("/summary", requireAdmin, getAnalyticsSummaryController);
router.get("/sessions", requireAdmin, getAllAnalyticsController);
router.get("/:callId", requireAdmin, getCallAnalyticsController);

export default router;
