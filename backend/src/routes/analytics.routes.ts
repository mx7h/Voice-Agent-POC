import { Router } from "express";

import {
  endAnalyticsController,
  getAllAnalyticsController,
  getAnalyticsSummaryController,
  getSessionAnalyticsController,
  recordTurnController,
  startAnalyticsController,
} from "../controllers/analytics.controller.js";
import { requireAdmin } from "../middleware/admin.middleware.js";

const router = Router();

// Reading analytics exposes every caller's session id and transcript.
router.get("/summary", requireAdmin, getAnalyticsSummaryController);
router.get("/sessions", requireAdmin, getAllAnalyticsController);
router.get("/:sessionId", requireAdmin, getSessionAnalyticsController);

router.post("/:sessionId/start", startAnalyticsController);
router.post("/:sessionId/turn", recordTurnController);
router.post("/:sessionId/end", endAnalyticsController);

export default router;
