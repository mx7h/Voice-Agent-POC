import { randomUUID } from "crypto";
import { StatusCodes } from "http-status-codes";

import { ORDER_STATUSES, type OrderStatus } from "../models/order.model.js";
import { orderRepository } from "../repositories/index.js";

import { analyticsService, restaurantService, sessionService } from "./index.js";

import { ApiError } from "../utils/api-error.js";
import { createEmptyCart } from "../utils/cart.js";
import { isObjectIdString } from "../utils/object-id.js";

export class OrderService {
  /**
   * Place Order
   *
   * The cart is checked, turned into an order and cleared under the session
   * lock, so a double click (or the UI and the voice agent ordering at the
   * same time) can only ever create one order for one cart.
   */
  async placeOrder(sessionId: string) {
    // Restaurant should be open
    await restaurantService.checkRestaurantOpen();

    const order = await sessionService.mutate(sessionId, async (session) => {
      const { cart, customer } = session;

      if (!cart.items.length) {
        throw new ApiError(StatusCodes.BAD_REQUEST, "Cart is empty");
      }

      if (!customer?.name || !customer.phone || !customer.email) {
        throw new ApiError(StatusCodes.BAD_REQUEST, "Customer details are incomplete");
      }

      const created = await orderRepository.createOrder({
        sessionId,
        orderNumber: this.generateOrderNumber(),
        customerName: customer.name,
        customerPhone: customer.phone,
        customerEmail: customer.email,
        items: cart.items,
        subtotal: cart.subtotal,
        tax: cart.tax,
        total: cart.total,
        orderStatus: "confirmed",
      });

      session.cart = createEmptyCart();
      session.currentState = "order_placed";

      return created;
    });

    void analyticsService.recordOrderPlaced(sessionId, order._id.toString());

    console.log("[ORDER PLACED]", {
      sessionId,
      orderId: order._id,
      orderNumber: order.orderNumber,
      total: order.total,
    });

    // TODO: send the confirmation email / SMS once those services exist.

    return order;
  }

  /**
   * Get order
   */
  async getOrder(orderId: string) {
    this.assertOrderId(orderId);

    const order = await orderRepository.getOrderById(orderId);

    if (!order) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Order not found");
    }

    return order;
  }

  /**
   * Orders placed from one session
   */
  async getOrdersBySession(sessionId: string) {
    return orderRepository.getOrdersBySession(sessionId);
  }

  /**
   * All recent orders (admin)
   */
  async getOrders() {
    return orderRepository.getOrders();
  }

  /**
   * Update order status
   */
  async updateOrderStatus(orderId: string, status: OrderStatus) {
    this.assertOrderId(orderId);

    if (!ORDER_STATUSES.includes(status)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `orderStatus must be one of: ${ORDER_STATUSES.join(", ")}`,
      );
    }

    const order = await orderRepository.updateOrderStatus(orderId, status);

    if (!order) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Order not found");
    }

    return order;
  }

  private assertOrderId(orderId: string) {
    if (!isObjectIdString(orderId)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Invalid order id");
    }
  }

  /**
   * Generate order number
   */
  private generateOrderNumber() {
    return `ORD-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
  }
}
