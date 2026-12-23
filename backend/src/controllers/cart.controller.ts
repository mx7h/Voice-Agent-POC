import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { cartService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

export class CartController {
  /**
   * GET /api/v1/cart/:sessionId
   */
  getCart = async (req: Request, res: Response) => {
    const cart = await cartService.getCart(req.params.sessionId as string);

    successResponse(res, cart, "Cart fetched successfully");
  };

  /**
   * POST /api/v1/cart/:sessionId/items
   */
  addToCart = async (req: Request, res: Response) => {
    const { menuId, quantity, selectedModifiers } = req.body ?? {};

    const { cart } = await cartService.addToCart(
      req.params.sessionId as string,
      menuId,
      quantity,
      selectedModifiers,
    );

    successResponse(res, cart, "Item added to cart successfully", StatusCodes.CREATED);
  };

  /**
   * DELETE /api/v1/cart/:sessionId/items/:cartItemId
   */
  removeFromCart = async (req: Request, res: Response) => {
    const { cart } = await cartService.removeFromCart(
      req.params.sessionId as string,
      req.params.cartItemId as string,
    );

    successResponse(res, cart, "Item removed from cart successfully");
  };

  /**
   * DELETE /api/v1/cart/:sessionId
   */
  clearCart = async (req: Request, res: Response) => {
    const cart = await cartService.clearCart(req.params.sessionId as string);

    successResponse(res, cart, "Cart cleared successfully");
  };
}

export const cartController = new CartController();
