import { Menu } from "../models/menu.model.js";

import { escapeRegex } from "../utils/escape-regex.js";

export class MenuRepository {
  /**
   * Get all available menu items
   */
  async getAvailableItems() {
    return Menu.find({ available: true }).lean();
  }

  /**
   * Get menu item by Mongo ID
   */
  async getMenuById(id: string) {
    return Menu.findById(id).lean();
  }

  /**
   * Available items whose name contains the given text (literal match,
   * case-insensitive).
   */
  async findMenusByName(name: string, limit = 5) {
    return Menu.find({
      name: { $regex: escapeRegex(name.trim()), $options: "i" },
      available: true,
    })
      .limit(limit)
      .lean();
  }

  /**
   * Search menu by text
   */
  async searchMenu(query: string) {
    return Menu.find({
      $text: {
        $search: query,
      },
      available: true,
    }).lean();
  }

  /**
   * Get menu by category
   */
  async getMenuByCategory(category: string) {
    return Menu.find({
      category,
      available: true,
    }).lean();
  }
}
