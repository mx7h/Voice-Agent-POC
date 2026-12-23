import type { Request, Response } from "express";

import { menuService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

export class MenuController {
  /**
   * GET /api/v1/menu  (available items)
   */
  getAllMenu = async (_req: Request, res: Response) => {
    const menu = await menuService.getAvailableItems();

    successResponse(res, menu, "Menu fetched successfully");
  };

  /**
   * GET /api/v1/menu/:id
   */
  getMenuById = async (req: Request, res: Response) => {
    const menuItem = await menuService.getMenuById(req.params.id as string);

    successResponse(res, menuItem, "Menu item fetched successfully");
  };

  /**
   * GET /api/v1/menu/search?q=pizza
   */
  searchMenu = async (req: Request, res: Response) => {
    const menu = await menuService.searchMenu(req.query.q as string);

    successResponse(res, menu, "Search completed successfully");
  };

  /**
   * GET /api/v1/menu/category/:category
   */
  getMenuByCategory = async (req: Request, res: Response) => {
    const menu = await menuService.getMenuByCategory(req.params.category as string);

    successResponse(res, menu, "Category fetched successfully");
  };
}

export const menuController = new MenuController();
