import type { Request, Response } from "express";

import { restaurantService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

export class RestaurantController {
  /**
   * GET /api/v1/restaurant
   */
  getRestaurant = async (_req: Request, res: Response) => {
    const restaurant = await restaurantService.getRestaurant();

    successResponse(res, restaurant, "Restaurant fetched successfully");
  };

  /**
   * GET /api/v1/restaurant/:id
   */
  getRestaurantById = async (req: Request, res: Response) => {
    const restaurant = await restaurantService.getRestaurantById(req.params.id as string);

    successResponse(res, restaurant, "Restaurant fetched successfully");
  };

  /**
   * PATCH /api/v1/restaurant/:id
   */
  updateRestaurant = async (req: Request, res: Response) => {
    const restaurant = await restaurantService.updateRestaurant(req.params.id as string, req.body);

    successResponse(res, restaurant, "Restaurant updated successfully");
  };

  /**
   * PATCH /api/v1/restaurant/:id/status
   */
  updateRestaurantStatus = async (req: Request, res: Response) => {
    const restaurant = await restaurantService.updateRestaurantStatus(
      req.params.id as string,
      req.body?.isOpen,
    );

    successResponse(res, restaurant, "Restaurant status updated successfully");
  };
}

export const restaurantController = new RestaurantController();
