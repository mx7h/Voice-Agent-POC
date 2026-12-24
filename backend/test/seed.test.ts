import { createDish, createRestaurant } from "./support/fixtures.js";
import { seed } from "./support/seed.js";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Menu } from "../src/models/menu.model.js";
import { Restaurant } from "../src/models/restaurant.model.js";
import { SEED_RESTAURANTS } from "../src/scripts/seed-data.js";

const dishes = SEED_RESTAURANTS.flatMap(({ menu }) => menu);
const [sample] = SEED_RESTAURANTS;

describe("seeding a database", async () => {
  // From before restaurants had slugs.
  const existing = await createRestaurant({ name: sample.name });
  await createDish(existing._id, { name: "The Owner's Own Dish" });

  await seed();
  await seed();

  it("adds every sample once, however often it runs", async () => {
    assert.equal(await Restaurant.countDocuments(), SEED_RESTAURANTS.length);
    assert.equal(await Menu.countDocuments(), dishes.length + 1);
  });

  it("adopts a restaurant that already exists, and keeps its dishes", async () => {
    const adopted = await Restaurant.findOne({ slug: sample.slug }).lean();

    assert.equal(String(adopted?._id), String(existing._id));
    assert.ok(await Menu.exists({ restaurantId: existing._id, name: "The Owner's Own Dish" }));
  });
});
