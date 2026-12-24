import { Order, type OrderStatus } from "../models/order.model.js";

export class OrderRepository {
  /**
   * Create a new order
   */
  async createOrder(orderData: object) {
    return Order.create(orderData);
  }

  /**
   * Get order by Mongo ID
   */
  async getOrderById(id: string) {
    return Order.findById(id).lean();
  }

  /**
   * Get the most recent orders of one session
   */
  async getOrdersBySession(sessionId: string, limit = 50) {
    return Order.find({ sessionId }).sort({ createdAt: -1 }).limit(limit).lean();
  }

  /**
   * Get the most recent orders of one account
   */
  async getOrdersByUser(userId: string, limit = 50) {
    return Order.find({ userId }).sort({ createdAt: -1 }).limit(limit).lean();
  }

  /**
   * Gives the guest orders of some sessions to an account
   */
  async assignGuestOrders(sessionIds: string[], userId: string) {
    await Order.updateMany(
      { sessionId: { $in: sessionIds }, userId: { $exists: false } },
      { $set: { userId } },
    );
  }

  /**
   * Get the most recent orders (admin)
   */
  async getOrders(limit = 200) {
    return Order.find().sort({ createdAt: -1 }).limit(limit).lean();
  }

  /**
   * Update order status
   */
  async updateOrderStatus(id: string, orderStatus: OrderStatus) {
    return Order.findByIdAndUpdate(
      id,
      { orderStatus },
      {
        new: true,
        runValidators: true,
      },
    ).lean();
  }
}
