import { Router } from "express";

import { startCallController } from "../controllers/call.controller.js";
import { requireLogin } from "../middleware/login.middleware.js";

const router = Router();

// Every call costs speech and LLM credit, so only signed-in visitors get one. The limits are
// applied after the other checks, by the service.
router.post("/", requireLogin("Sign in to order by voice"), startCallController);

export default router;
