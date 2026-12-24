import { Router } from "express";
import { liveKitController } from "../controllers/livekit.controller.js";
import { requireLogin } from "../middleware/login.middleware.js";
import { limitPerUser, limitPerVisitor } from "../middleware/rate-limit.middleware.js";
import { requireSessionAccess } from "../middleware/session.middleware.js";
import { HOUR, MINUTE } from "../utils/request-limit.js";

const router = Router();

// Every token can start a call that costs speech and LLM credit, so only signed-in visitors get
// one. The hourly limits keep a single person from using up the calls of everybody else, also
// with several accounts.
router.post(
  "/token/:sessionId",
  requireLogin("Sign in to order by voice"),
  requireSessionAccess,
  limitPerUser({ name: "call", limit: 10, windowSeconds: 10 * MINUTE }),
  limitPerVisitor({ name: "call-hour", limit: 20, windowSeconds: HOUR }),
  liveKitController.createToken,
);

export default router;
