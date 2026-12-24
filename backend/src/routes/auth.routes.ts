import { Router } from "express";

import { authController } from "../controllers/auth.controller.js";
import { requireLogin } from "../middleware/login.middleware.js";
import { limitPerVisitor } from "../middleware/rate-limit.middleware.js";
import { HOUR, MINUTE } from "../utils/request-limit.js";

const router = Router();

// Checking a password is slow on purpose, so these limits also protect the server itself.
const limitSignIns = limitPerVisitor({ name: "sign-in", limit: 30, windowSeconds: 15 * MINUTE });

router.get("/me", authController.getMe);

router.post(
  "/register",
  limitPerVisitor({ name: "register", limit: 10, windowSeconds: HOUR }),
  authController.register,
);

router.post("/login", limitSignIns, authController.loginWithPassword);
router.post("/google", limitSignIns, authController.loginWithGoogle);
router.post("/password", requireLogin(), limitSignIns, authController.changePassword);
router.post("/logout", authController.logout);

export default router;
