import { Router } from "express";

import { restaurantController } from "../controllers/restaurant.controller.js";
import { requireAdmin } from "../middleware/admin.middleware.js";

const router = Router();

// GET /api/v1/restaurants
router.get("/", restaurantController.getRestaurants);

// GET /api/v1/restaurants/:slugOrId
router.get("/:slugOrId", restaurantController.getRestaurant);

// GET /api/v1/restaurants/:slugOrId/menu
router.get("/:slugOrId/menu", restaurantController.getMenu);

// PATCH /api/v1/restaurants/:id
router.patch("/:id", requireAdmin, restaurantController.updateRestaurant);

// PATCH /api/v1/restaurants/:id/status
router.patch("/:id/status", requireAdmin, restaurantController.updateRestaurantStatus);

export default router;
