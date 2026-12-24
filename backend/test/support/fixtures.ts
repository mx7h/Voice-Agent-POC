import "./app.js";

import type { Types } from "mongoose";

import { Menu } from "../../src/models/menu.model.js";
import { Restaurant } from "../../src/models/restaurant.model.js";
import { sessionService } from "../../src/services/index.js";

export const GUEST = { name: "Asha", phone: "9998887776" };

export const createRestaurant = (details: object = {}) =>
  Restaurant.create({
    name: "Test Diner",
    address: "1 Test Street",
    phone: "1",
    email: "diner@example.com",
    openingHours: "all day",
    isOpen: true,
    ...details,
  });

export const createDish = (restaurantId: Types.ObjectId | string, details: object) =>
  new Menu({ restaurantId, name: "Soup", category: "Test", basePrice: 100, ...details }).save();

/** Needs a size, which has no `minSelection` on purpose, and takes up to two toppings. */
export const createPizza = (restaurantId: Types.ObjectId | string) =>
  createDish(restaurantId, {
    name: "Margherita Pizza",
    basePrice: 300,
    modifierGroups: [
      {
        name: "Size",
        required: true,
        multiple: false,
        options: [
          { name: "Small", price: 0 },
          { name: "Large", price: 150 },
        ],
      },
      {
        name: "Toppings",
        required: false,
        multiple: true,
        minSelection: 0,
        maxSelection: 2,
        options: [
          { name: "Olives", price: 20 },
          { name: "Corn", price: 20 },
          { name: "Jalapeno", price: 30, available: false },
        ],
      },
    ],
  });

export const SMALL = [{ groupName: "Size", optionName: "Small" }];
export const LARGE = [{ groupName: "Size", optionName: "Large" }];

/** A session whose guest has filled in the details form. */
export const createSession = async (restaurantId: Types.ObjectId | string) => {
  const { sessionId } = await sessionService.createSession(String(restaurantId));

  await sessionService.setCustomer(sessionId, GUEST);

  return sessionId;
};
