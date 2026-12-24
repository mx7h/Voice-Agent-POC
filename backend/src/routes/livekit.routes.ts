import { Router } from "express";
import { liveKitController } from "../controllers/livekit.controller.js";
import { limitPerVisitor } from "../middleware/rate-limit.middleware.js";
import { HOUR, MINUTE } from "../utils/request-limit.js";

const router = Router();

// Every token can start a call that costs speech and LLM credit. The hourly limit keeps a single
// visitor from using up the calls of everybody else.
router.get(
  "/token/:sessionId",
  limitPerVisitor({ name: "call", limit: 10, windowSeconds: 10 * MINUTE }),
  limitPerVisitor({ name: "call-hour", limit: 20, windowSeconds: HOUR }),
  liveKitController.createToken,
);

export default router;
