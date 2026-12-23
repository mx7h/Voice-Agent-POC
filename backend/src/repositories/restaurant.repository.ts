import { Restaurant } from "../models/restaurant.model.js";

export interface RestaurantUpdate {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  openingHours?: string;
  timezone?: string;
  isOpen?: boolean;
}

export class RestaurantRepository {
  async getRestaurant() {
    return Restaurant.findOne().lean();
  }

  async getRestaurantById(id: string) {
    return Restaurant.findById(id).lean();
  }

  async updateRestaurant(id: string, data: RestaurantUpdate) {
    return Restaurant.findByIdAndUpdate(id, data, {
      new: true,
      runValidators: true,
    }).lean();
  }
}
