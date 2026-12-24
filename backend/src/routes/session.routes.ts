import { Router } from "express";
import { sessionController } from "../controllers/session.controller.js";
import { ipKey, rateLimit } from "../middleware/rate-limit.middleware.js";

const router = Router();

const MINUTE = 60;

router.post(
  "/",
  rateLimit({ name: "session", limit: 30, windowSeconds: 10 * MINUTE, key: ipKey }),
  sessionController.createSession,
);

router.get("/:sessionId", sessionController.getSession);

router.put("/:sessionId/customer", sessionController.setCustomer);

router.delete("/:sessionId", sessionController.deleteSession);

export default router;
