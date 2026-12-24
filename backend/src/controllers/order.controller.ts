import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { userIdOf } from "../middleware/login.middleware.js";
import { orderService } from "../services/index.js";
import { successResponse } from "../utils/api-response.js";

/**
 * The session an orders request is scoped to, if it names exactly one.
 * (A repeated query parameter arrives as an array and is NOT a scope.)
 */
export const getSessionScope = (req: Request) =>
  typeof req.query.sessionId === "string" && req.query.sessionId ? req.query.sessionId : undefined;

export class OrderController {
  /**
   * POST /api/v1/orders/:sessionId
   */
  placeOrder = async (req: Request, res: Response) => {
    const order = await orderService.placeOrder(req.params.sessionId as string);

    successResponse(res, order, "Order placed successfully", StatusCodes.CREATED);
  };

  /**
   * GET /api/v1/orders?sessionId=...  (orders of one session)
   * GET /api/v1/orders                (all recent orders, admin only)
   */
  getOrders = async (req: Request, res: Response) => {
    const sessionId = getSessionScope(req);

    const orders = sessionId
      ? await orderService.getOrdersBySession(sessionId, userIdOf(req))
      : await orderService.getOrders();

    successResponse(res, orders, "Orders fetched successfully");
  };

  /**
   * GET /api/v1/orders/:id?sessionId=...  (the guest who placed it)
   * GET /api/v1/orders/:id                (admin only)
   */
  getOrder = async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const sessionId = getSessionScope(req);

    const order = sessionId
      ? await orderService.getOrderForSession(id, sessionId, userIdOf(req))
      : await orderService.getOrder(id);

    successResponse(res, order, "Order fetched successfully");
  };

  /**
   * GET /api/v1/me/orders  (the signed-in visitor's orders)
   */
  getMyOrders = async (req: Request, res: Response) => {
    const orders = await orderService.getOrdersByUser(userIdOf(req) as string);

    successResponse(res, orders, "Orders fetched successfully");
  };

  /**
   * POST /api/v1/me/orders/claim  { sessionIds }
   */
  claimGuestOrders = async (req: Request, res: Response) => {
    await orderService.claimGuestOrders(req.body, userIdOf(req) as string);

    successResponse(res, null, "Orders added to your account");
  };

  /**
   * GET /api/v1/me/orders/:id
   */
  getMyOrder = async (req: Request, res: Response) => {
    const order = await orderService.getOrderForUser(
      req.params.id as string,
      userIdOf(req) as string,
    );

    successResponse(res, order, "Order fetched successfully");
  };

  /**
   * PATCH /api/v1/orders/:id/status
   */
  updateOrderStatus = async (req: Request, res: Response) => {
    const order = await orderService.updateOrderStatus(
      req.params.id as string,
      req.body?.orderStatus,
    );

    successResponse(res, order, "Order status updated successfully");
  };
}

export const orderController = new OrderController();
