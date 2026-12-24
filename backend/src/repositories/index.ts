import { RestaurantRepository } from "./restaurant.repository.js";
import { MenuRepository } from "./menu.repository.js";
import { OrderRepository } from "./order.repository.js";
import { UserRepository } from "./user.repository.js";

export type { RestaurantUpdate } from "./restaurant.repository.js";
export { isDuplicateKeyError } from "./user.repository.js";
export const restaurantRepository = new RestaurantRepository();
export const menuRepository = new MenuRepository();
export const orderRepository = new OrderRepository();
export const userRepository = new UserRepository();
