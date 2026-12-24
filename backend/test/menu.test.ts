import { createDish, createPizza, createRestaurant, LARGE, SMALL } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Menu } from "../src/models/menu.model.js";
import { MissingModifiersError } from "../src/services/menu.service.js";
import { menuService } from "../src/services/index.js";
import { ApiError } from "../src/utils/api-error.js";

const restaurant = await createRestaurant();
const restaurantId = String(restaurant._id);

const pizza = await createPizza(restaurantId);
const combo = await createDish(restaurantId, {
  name: "Burger Combo",
  basePrice: 200,
  modifierGroups: [
    {
      name: "Meal",
      required: true,
      options: [
        {
          name: "Combo",
          price: 80,
          modifierGroups: [
            {
              name: "Drink",
              required: true,
              options: [
                { name: "Cola", price: 0 },
                { name: "Water", price: 0 },
              ],
            },
          ],
        },
        { name: "Burger only", price: 0 },
      ],
    },
  ],
});

await createDish(restaurantId, { name: "Chicken Burger" });
await createDish(restaurantId, { name: "Chicken Wrap" });
await createDish(restaurantId, { name: "C++ Burger (large)" });
await createDish(restaurantId, { name: "Hidden Soup", available: false });

describe("selection limits of a dish", () => {
  it("stores a required group with a minimum of one", async () => {
    const stored = await Menu.findById(pizza._id).lean();

    assert.equal(stored?.modifierGroups[0].minSelection, 1);
  });

  it("stores a single-choice group with a maximum of one", async () => {
    const stored = await Menu.findById(pizza._id).lean();

    assert.equal(stored?.modifierGroups[0].maxSelection, 1);
  });

  it("does the same for a group inside an option", async () => {
    const stored = await Menu.findById(combo._id).lean();
    const [meal] = stored?.modifierGroups[0].options ?? [];

    assert.equal(meal.modifierGroups?.[0].minSelection, 1);
  });
});

describe("choosing modifiers", async () => {
  const pizzaItem = await menuService.getMenuItem(restaurantId, String(pizza._id));
  const comboItem = await menuService.getMenuItem(restaurantId, String(combo._id));

  it("ignores upper and lower case, and takes names and prices from the menu", () => {
    const chosen = menuService.resolveSelection(pizzaItem, [
      { groupName: "size", optionName: "LARGE" },
      { groupName: "Toppings", optionName: "olives" },
    ]);

    assert.deepEqual(chosen, [
      { groupName: "Size", optionName: "Large", price: 150 },
      { groupName: "Toppings", optionName: "Olives", price: 20 },
    ]);
    assert.equal(menuService.calculateItemPrice(300, chosen), 470);
  });

  it("names the groups that still need a choice", () => {
    assert.throws(
      () => menuService.resolveSelection(pizzaItem, []),
      (error) =>
        error instanceof MissingModifiersError &&
        error instanceof ApiError &&
        error.statusCode === 400 &&
        error.missingGroups[0].name === "Size",
    );
  });

  it("counts the same option chosen twice as one", () => {
    const olives = { groupName: "Toppings", optionName: "Olives" };
    const corn = { groupName: "Toppings", optionName: "Corn" };

    assert.equal(
      menuService.resolveSelection(pizzaItem, [...SMALL, olives, corn, olives]).length,
      3,
    );
  });

  it("refuses two sizes", () => {
    assert.throws(() => menuService.resolveSelection(pizzaItem, [...SMALL, ...LARGE]), /Too many/);
  });

  it("refuses options and groups that do not exist or are sold out", () => {
    const choose = (groupName: string, optionName: string) => () =>
      menuService.resolveSelection(pizzaItem, [...SMALL, { groupName, optionName }]);

    assert.throws(choose("Toppings", "Pineapple"), /not a valid option/);
    assert.throws(choose("Toppings", "Jalapeno"), /not a valid option/);
    assert.throws(choose("Crust", "Thin"), /not available/);
  });

  it("asks for a group inside an option only when that option is chosen", () => {
    const meal = (optionName: string) => ({ groupName: "Meal", optionName });

    assert.throws(
      () => menuService.resolveSelection(comboItem, [meal("Combo")]),
      (error) => error instanceof MissingModifiersError && error.missingGroups[0].name === "Drink",
    );
    assert.equal(menuService.resolveSelection(comboItem, [meal("Burger only")]).length, 1);
    assert.deepEqual(
      menuService
        .resolveSelection(comboItem, [meal("Combo"), { groupName: "Drink", optionName: "Cola" }])
        .map(({ price }) => price),
      [80, 0],
    );
  });
});

describe("finding a dish", () => {
  const find = (name: string) => menuService.findMenuByName(restaurantId, name);

  it("treats special characters in a name as plain text", async () => {
    assert.equal((await find("C++ Burger (large)")).name, "C++ Burger (large)");
    await assert.rejects(find("."), ApiError);
  });

  it("names the candidates when part of a name fits several dishes", async () => {
    await assert.rejects(find("Chicken"), {
      statusCode: 409,
      message: /(?=.*Chicken Burger)(?=.*Chicken Wrap)/,
    });
  });

  it("prefers the dish with exactly this name", async () => {
    assert.equal((await find("chicken burger")).name, "Chicken Burger");
  });

  it("leaves out dishes that are not available", async () => {
    const dishes = (await menuService.getAvailableItems(restaurantId)) as { name: string }[];
    const names = dishes.map(({ name }) => name);

    assert.ok(names.includes("Chicken Wrap") && !names.includes("Hidden Soup"));
    await assert.rejects(find("Hidden Soup"), { statusCode: 404 });
  });

  it("refuses an id that is none", async () => {
    await assert.rejects(menuService.getMenuItem(restaurantId, "not-an-id"), { statusCode: 400 });
  });
});
