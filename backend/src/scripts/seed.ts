import "dotenv/config";

import mongoose from "mongoose";

import { connectDB } from "../config/mongodb.js";

import { Menu } from "../models/menu.model.js";
import { Restaurant } from "../models/restaurant.model.js";

import { SEED_RESTAURANTS } from "./seed-data.js";

/**
 * Adds the sample restaurants and dishes, or updates them when they exist.
 * Nothing is ever deleted, so it is safe to run again on a live database.
 */
async function seed() {
  await connectDB();

  for (const { menu, ...details } of SEED_RESTAURANTS) {
    // A restaurant created before slugs existed is recognised by its name and adopted.
    const restaurant =
      (await Restaurant.findOne({ slug: details.slug })) ??
      (await Restaurant.findOne({ name: details.name, slug: { $exists: false } })) ??
      new Restaurant();

    restaurant.set(details);
    await restaurant.save();

    for (const dish of menu) {
      const key = { restaurantId: restaurant._id, name: dish.name };

      const item = (await Menu.findOne(key)) ?? new Menu(key);

      // `save` (unlike an update query) runs the hooks that normalise selection limits.
      item.set(dish);
      await item.save();
    }

    console.log(`${restaurant.name}: ${menu.length} dishes`);
  }
}

seed()
  .then(() => console.log("Database seeded successfully"))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
