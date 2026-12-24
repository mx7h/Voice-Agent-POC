import { Router } from "express";
import { sessionController } from "../controllers/session.controller.js";
import { limitPerVisitor } from "../middleware/rate-limit.middleware.js";
import { requireSessionAccess } from "../middleware/session.middleware.js";
import { MINUTE } from "../utils/request-limit.js";

const router = Router();

router.post(
  "/",
  limitPerVisitor({ name: "session", limit: 30, windowSeconds: 10 * MINUTE }),
  sessionController.createSession,
);

router.use("/:sessionId", requireSessionAccess);

router.get("/:sessionId", sessionController.getSession);

router.put(
  "/:sessionId/customer",
  limitPerVisitor({ name: "customer", limit: 60, windowSeconds: MINUTE }),
  sessionController.setCustomer,
);

router.delete("/:sessionId", sessionController.deleteSession);

export default router;
