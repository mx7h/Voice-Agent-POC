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
import { limitPerVisitor } from "../middleware/rate-limit.middleware.js";
import { requireSessionAccess } from "../middleware/session.middleware.js";
import { MINUTE } from "../utils/request-limit.js";

const router = Router();

// Reading analytics exposes every caller's session id and transcript.
router.get("/summary", requireAdmin, getAnalyticsSummaryController);
router.get("/sessions", requireAdmin, getAllAnalyticsController);
router.get("/:sessionId", requireAdmin, getSessionAnalyticsController);

// Written by the visitor's browser during a call, so only for a session that exists.
const callEvent = [
  limitPerVisitor({ name: "analytics", limit: 120, windowSeconds: MINUTE }),
  requireSessionAccess,
];

router.post("/:sessionId/start", callEvent, startAnalyticsController);
router.post("/:sessionId/turn", callEvent, recordTurnController);
router.post("/:sessionId/end", callEvent, endAnalyticsController);

export default router;
