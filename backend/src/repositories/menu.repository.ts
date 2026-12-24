import { Menu } from "../models/menu.model.js";

import { escapeRegex } from "../utils/escape-regex.js";

export class MenuRepository {
  /**
   * Get all available menu items of one restaurant
   */
  async getAvailableItems(restaurantId: string) {
    return Menu.find({ restaurantId, available: true }).lean();
  }

  /**
   * Get a menu item, only if it belongs to the restaurant
   */
  async getMenuItem(restaurantId: string, id: string) {
    return Menu.findOne({ _id: id, restaurantId }).lean();
  }

  /**
   * Available items of one restaurant whose name contains the given text
   * (literal match, case-insensitive).
   */
  async findMenusByName(restaurantId: string, name: string, limit = 5) {
    return Menu.find({
      restaurantId,
      name: { $regex: escapeRegex(name.trim()), $options: "i" },
      available: true,
    })
      .limit(limit)
      .lean();
  }

  /**
   * Search one restaurant's menu by text
   */
  async searchMenu(restaurantId: string, query: string) {
    return Menu.find({
      $text: {
        $search: query,
      },
      restaurantId,
      available: true,
    }).lean();
  }
}
