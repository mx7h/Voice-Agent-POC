import { Router } from "express";
import { liveKitController } from "../controllers/livekit.controller.js";
import { ipKey, rateLimit } from "../middleware/rate-limit.middleware.js";

const router = Router();

const MINUTE = 60;

const maxCallsPerHour = Number(process.env.MAX_CALLS_PER_HOUR) || 100;

// Every token can start a call that costs speech and LLM credit. The second limit covers all
// visitors together, so the bill stays bounded even if somebody rotates addresses.
router.get(
  "/token/:sessionId",
  rateLimit({ name: "call", limit: 10, windowSeconds: 10 * MINUTE, key: ipKey }),
  rateLimit({
    name: "call-total",
    limit: maxCallsPerHour,
    windowSeconds: 60 * MINUTE,
    key: () => "all",
  }),
  liveKitController.createToken,
);

export default router;
