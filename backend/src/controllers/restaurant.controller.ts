import type { Request, Response } from "express";

import { menuService, restaurantService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

export class RestaurantController {
  /**
   * GET /api/v1/restaurants
   */
  getRestaurants = async (_req: Request, res: Response) => {
    const restaurants = await restaurantService.getRestaurants();

    successResponse(res, restaurants, "Restaurants fetched successfully");
  };

  /**
   * GET /api/v1/restaurants/:slugOrId
   */
  getRestaurant = async (req: Request, res: Response) => {
    const restaurant = await restaurantService.getRestaurantBySlugOrId(
      req.params.slugOrId as string,
    );

    successResponse(res, restaurant, "Restaurant fetched successfully");
  };

  /**
   * GET /api/v1/restaurants/:slugOrId/menu  (available items)
   */
  getMenu = async (req: Request, res: Response) => {
    const restaurant = await restaurantService.getRestaurantBySlugOrId(
      req.params.slugOrId as string,
    );

    const menu = await menuService.getAvailableItems(String(restaurant._id));

    successResponse(res, menu, "Menu fetched successfully");
  };

  /**
   * PATCH /api/v1/restaurants/:id
   */
  updateRestaurant = async (req: Request, res: Response) => {
    const restaurant = await restaurantService.updateRestaurant(req.params.id as string, req.body);

    successResponse(res, restaurant, "Restaurant updated successfully");
  };

  /**
   * PATCH /api/v1/restaurants/:id/status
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
