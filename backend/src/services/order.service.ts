import { randomUUID } from "crypto";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";

import { ORDER_STATUSES, type OrderStatus } from "../models/order.model.js";
import { orderRepository } from "../repositories/index.js";

import { restaurantService, sessionService } from "./index.js";

import { ApiError } from "../utils/api-error.js";
import { createEmptyCart } from "../utils/cart.js";
import { isObjectIdString } from "../utils/object-id.js";
import { HOUR, useLimit } from "../utils/request-limit.js";

/** Applies to orders placed on screen and by voice. */
const ORDERS_PER_SESSION = { name: "order-session", limit: 5, windowSeconds: HOUR };

const MAX_ORDER_TOTAL = 50_000;

const claimSchema = z.strictObject({ sessionIds: z.array(z.string().max(100)).max(100) });

/**
 * Thrown when the guest has not filled in the details form yet. REST turns it
 * into a 400; the voice agent opens the form on the customer's screen.
 */
export class CustomerDetailsRequiredError extends ApiError {
  constructor() {
    super(StatusCodes.BAD_REQUEST, "Name and phone number are required to place the order");
  }
}

export class OrderService {
  /**
   * Place Order
   *
   * The cart is checked, turned into an order and cleared under the session
   * lock, so a double click (or the UI and the voice agent ordering at the
   * same time) can only ever create one order for one cart. `callId` is given for
   * an order placed by voice.
   */
  async placeOrder(sessionId: string, { callId }: { callId?: string } = {}) {
    const { restaurantId } = await sessionService.getSession(sessionId);
    const restaurant = await restaurantService.requireOpenRestaurant(restaurantId);

    const order = await sessionService.mutate(sessionId, async (session) => {
      const { cart, customer } = session;

      if (!cart.items.length) {
        throw new ApiError(StatusCodes.BAD_REQUEST, "Cart is empty");
      }

      if (!customer?.name || !customer.phone) {
        throw new CustomerDetailsRequiredError();
      }

      if (!Number.isFinite(cart.total) || cart.total > MAX_ORDER_TOTAL) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          `Orders above ₹${MAX_ORDER_TOTAL.toLocaleString("en-IN")} cannot be placed here. Please remove some items.`,
        );
      }

      await useLimit(ORDERS_PER_SESSION, sessionId);

      const created = await orderRepository.createOrder({
        sessionId,
        userId: session.userId,
        restaurantId,
        restaurantName: restaurant.name,
        orderNumber: this.generateOrderNumber(),
        customerName: customer.name,
        customerPhone: customer.phone,
        items: cart.items,
        subtotal: cart.subtotal,
        tax: cart.tax,
        total: cart.total,
        source: callId ? "voice" : "tap",
        callId,
        orderStatus: "confirmed",
      });

      session.cart = createEmptyCart();
      session.currentState = "order_placed";

      return created;
    });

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
   * An order as seen by the visitor who placed it. Orders carry a name and phone
   * number, so knowing the order id alone is not enough: any other caller gets
   * the same "not found" as for an id that does not exist.
   */
  async getOrderForSession(orderId: string, sessionId: string, userId?: string) {
    const order = await this.getOrder(orderId);

    if (order.sessionId !== sessionId || !this.mayRead(order, userId)) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Order not found");
    }

    return order;
  }

  /**
   * Orders placed from one session
   */
  async getOrdersBySession(sessionId: string, userId?: string) {
    const orders = await orderRepository.getOrdersBySession(sessionId);

    return orders.filter((order) => this.mayRead(order, userId));
  }

  async getOrderForUser(orderId: string, userId: string) {
    const order = await this.getOrder(orderId);

    if (!order.userId || String(order.userId) !== userId) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Order not found");
    }

    return order;
  }

  /**
   * Orders of one account, from every device
   */
  async getOrdersByUser(userId: string) {
    return orderRepository.getOrdersByUser(userId);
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

  /** An order of an account can only be read while signed in to it. */
  private mayRead(order: { userId?: unknown }, userId?: string) {
    return !order.userId || String(order.userId) === userId;
  }

  /**
   * Moves orders placed as a guest into the account the visitor signed in to.
   * Knowing a session id already allows reading its guest orders.
   */
  async claimGuestOrders(input: unknown, userId: string) {
    const claim = claimSchema.safeParse(input);

    if (!claim.success) throw new ApiError(StatusCodes.BAD_REQUEST, "Invalid request");

    await orderRepository.assignGuestOrders(claim.data.sessionIds, userId);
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
