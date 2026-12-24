import { StatusCodes } from "http-status-codes";

import { restaurantRepository, type RestaurantUpdate } from "../repositories/index.js";
import { ApiError } from "../utils/api-error.js";
import { isObjectIdString } from "../utils/object-id.js";

/**
 * Fields an admin may change through the API (anything else is ignored).
 */
const UPDATABLE_FIELDS = [
  "name",
  "address",
  "phone",
  "email",
  "openingHours",
  "timezone",
  "isOpen",
] as const satisfies readonly (keyof RestaurantUpdate)[];

export class RestaurantService {
  async getRestaurants() {
    return restaurantRepository.getRestaurants();
  }

  /**
   * Links use the slug; restaurants without one are addressed by id.
   */
  async getRestaurantBySlugOrId(slugOrId: string) {
    const restaurant =
      (await restaurantRepository.getRestaurantBySlug(slugOrId)) ??
      (isObjectIdString(slugOrId) ? await restaurantRepository.getRestaurantById(slugOrId) : null);

    if (!restaurant) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Restaurant not found");
    }

    return restaurant;
  }

  async getRestaurantById(id: string) {
    this.assertId(id);

    const restaurant = await restaurantRepository.getRestaurantById(id);

    if (!restaurant) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Restaurant not found");
    }

    return restaurant;
  }

  async updateRestaurant(id: string, data: Record<string, unknown> = {}) {
    this.assertId(id);

    const update: Record<string, unknown> = {};

    for (const field of UPDATABLE_FIELDS) {
      if (data[field] !== undefined) {
        update[field] = data[field];
      }
    }

    if (Object.keys(update).length === 0) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Provide at least one of: ${UPDATABLE_FIELDS.join(", ")}`,
      );
    }

    if ("isOpen" in update && typeof update.isOpen !== "boolean") {
      throw new ApiError(StatusCodes.BAD_REQUEST, "isOpen must be a boolean");
    }

    const restaurant = await restaurantRepository.updateRestaurant(id, update as RestaurantUpdate);

    if (!restaurant) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Restaurant not found");
    }

    return restaurant;
  }

  async updateRestaurantStatus(id: string, isOpen: unknown) {
    if (typeof isOpen !== "boolean") {
      throw new ApiError(StatusCodes.BAD_REQUEST, "isOpen must be a boolean");
    }

    return this.updateRestaurant(id, { isOpen });
  }

  /**
   * The restaurant, or an error when it is not taking orders.
   */
  async requireOpenRestaurant(id: string) {
    const restaurant = await this.getRestaurantById(id);

    if (!restaurant.isOpen) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Restaurant is currently closed");
    }

    return restaurant;
  }

  private assertId(id: string) {
    if (!isObjectIdString(id)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Invalid restaurant id");
    }
  }
}
