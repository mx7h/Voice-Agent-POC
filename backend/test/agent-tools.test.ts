import { createDish, createPizza, createRestaurant } from "./support/fixtures.js";
import { createSession, GUEST } from "./support/fixtures.js";

import assert from "node:assert/strict";
import { beforeEach, describe, it, mock } from "node:test";

import { Types } from "mongoose";

import { AgentFunctions, type AgentClientMessage } from "../src/agent/functions.js";
import { createAgentTools } from "../src/agent/tools.js";
import { Call } from "../src/models/call.model.js";
import { Order } from "../src/models/order.model.js";
import { menuService, orderService, sessionService } from "../src/services/index.js";

const restaurantId = String((await createRestaurant())._id);
const pizzaId = String((await createPizza(restaurantId))._id);
const burgerId = String((await createDish(restaurantId, { name: "Chicken Burger" }))._id);
const hiddenId = String((await createDish(restaurantId, { name: "Off", available: false }))._id);
await createDish(restaurantId, { name: "Chicken Wrap" });

const other = String((await createRestaurant({ slug: "other", name: "Other Place" }))._id);
const noodlesId = String((await createDish(other, { name: "Other Noodles" }))._id);

const small = [{ groupName: "Size", name: "Small" }];
const large = [{ groupName: "Size", name: "Large" }];

let sessionId: string;
let callId: string;
/** What the agent sent to the customer's screen. */
let messages: AgentClientMessage[];
/** Calls a tool in the way the language model does. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let run: (name: string, input?: object) => Promise<any>;

beforeEach(async () => {
  sessionId = await createSession(restaurantId);
  messages = [];

  const call = await Call.create({
    room: `room-${sessionId}`,
    sessionId,
    userId: new Types.ObjectId(),
    restaurantId,
    status: "active",
    isOpen: true,
  });
  callId = String(call._id);

  const functions = new AgentFunctions({
    sessionId,
    restaurantId,
    callId,
    notifyClient: (message) => messages.push(message),
  });
  const tools = createAgentTools(functions) as unknown as {
    name: string;
    execute: (input: object, options: object) => Promise<unknown>;
  }[];

  run = async (name, input = {}) => {
    const tool = tools.find((candidate) => candidate.name === name);

    assert.ok(tool, `no tool named ${name}`);
    return tool.execute(input, { ctx: {}, toolCallId: "test" });
  };
});

const addPizza = (selectedModifiers: unknown, quantity: unknown = 1) =>
  run("addToCart", { menuId: pizzaId, quantity, selectedModifiers });

describe("the menu by voice", () => {
  it("lists dishes in short form", async () => {
    const { success, items } = await run("listMenu");

    assert.ok(success);
    assert.deepEqual(Object.keys(items[0]).sort(), ["id", "n", "price"]);
  });

  it("finds a dish by name, with its limits and without sold-out options", async () => {
    const { n: name, mods } = await run("getMenuItem", { menuId: "Margherita Pizza" });

    assert.equal(name, "Margherita Pizza");
    assert.deepEqual([mods[0].g, mods[0].min, mods[0].max], ["Size", 1, 1]);
    assert.deepEqual(
      mods[1].opts.map(({ n }: { n: string }) => n),
      ["Olives", "Corn"],
    );
  });

  it("asks which dish is meant, and says when one is sold out", async () => {
    assert.match((await run("getMenuItem", { menuId: "Chicken" })).message, /Several/);
    assert.match((await run("getMenuItem", { menuId: hiddenId })).message, /unavailable/);
  });

  it("stays inside the restaurant", async () => {
    assert.equal((await run("getMenuItem", { menuId: "Other Noodles" })).success, false);
    assert.equal((await run("getMenuItem", { menuId: noodlesId })).success, false);
    assert.deepEqual((await run("searchMenu", { query: "noodles" })).items, []);

    const theirs = await new AgentFunctions({ sessionId, restaurantId: other, callId }).searchMenu(
      "noodles",
    );
    assert.equal((theirs.items as unknown[]).length, 1);
  });
});

describe("the cart by voice", () => {
  it("asks for a missing choice and changes nothing", async () => {
    const answer = await addPizza([]);

    assert.equal(answer.requiresCustomerInput, true);
    assert.equal(answer.missingModifierGroups[0].g, "Size");
    assert.deepEqual(messages, []);
  });

  it("accepts a quantity and choices sent as text, and updates the screen", async () => {
    const answer = await addPizza(JSON.stringify(large), "2");

    assert.equal(answer.total, 945);
    assert.deepEqual(
      messages.map(({ type }) => type),
      ["cart_updated"],
    );
  });

  it("refuses choices it cannot read instead of ignoring them", async () => {
    for (const unreadable of ["[{groupName:'Size',name:'Small'}]", small[0]]) {
      assert.match((await addPizza(unreadable)).message, /selectedModifiers must be an array/);
    }
  });

  it("refuses a name in place of an id, and too many of one dish", async () => {
    const add = (menuId: string, quantity: number) =>
      run("addToCart", { menuId, quantity, selectedModifiers: small });

    assert.match((await add("Margherita Pizza", 1)).message, /Invalid menu item id/);
    assert.match((await add(pizzaId, 21)).message, /at most 20/);
  });

  it("removes the line the customer means", async () => {
    await addPizza(large, 2);
    await addPizza(small);
    const { items } = await run("getCart");
    const line = items.find(({ mods }: { mods: { n: string }[] }) => mods[0].n === "Small");

    messages.length = 0;
    const answer = await run("removeFromCart", { cartItemId: line.id });

    assert.match(answer.message, /Removed 1 Margherita Pizza/);
    assert.deepEqual([answer.itemsLeft, answer.total], [1, 945]);
    assert.equal(messages[0].type, "cart_updated");
    assert.equal((await run("getCart")).items[0].qty, 2);
  });

  it("sends the model back to the cart when a line does not exist", async () => {
    for (const cartItemId of ["gone", "   ", "x".repeat(5000)]) {
      const answer = await run("removeFromCart", { cartItemId });

      assert.equal(answer.success, false);
      assert.match(answer.message, /getCart/);
    }

    assert.deepEqual(messages, []);
  });

  it("does not take an ended session for a missing line", async () => {
    const functions = new AgentFunctions({ sessionId: "ended", restaurantId, callId });

    assert.match(
      String((await functions.removeFromCart({ cartItemId: "x" })).message),
      /Session not found/,
    );
  });
});

describe("ordering by voice", () => {
  it("needs a yes, places the order once and shows it", async () => {
    await addPizza(large, 2);

    assert.equal((await run("placeOrder", { confirmed: false })).success, false);

    const answer = await run("placeOrder", { confirmed: true });
    const shown = messages.at(-1);

    assert.match(answer.orderNumber, /^ORD-/);
    assert.equal(answer.total, 945);
    assert.ok(shown?.type === "order_placed" && /^[a-f0-9]{24}$/.test(shown.orderId));
    assert.match((await run("placeOrder", { confirmed: true })).message, /Cart is empty/);
  });

  it("opens the details form when name and phone are missing, then goes on", async () => {
    await sessionService.mutate(sessionId, (session) => {
      session.customer = null;
    });
    await run("addToCart", { menuId: burgerId, quantity: 1, selectedModifiers: [] });

    const answer = await run("placeOrder", { confirmed: true });

    assert.equal(answer.requiresCustomerDetails, true);
    assert.equal(messages.at(-1)?.type, "details_needed");

    await sessionService.setCustomer(sessionId, GUEST);
    assert.equal((await run("placeOrder", { confirmed: true })).success, true);
  });
});

describe("when something breaks during a call", () => {
  it("goes on when the customer's screen cannot be reached", async () => {
    const functions = new AgentFunctions({
      sessionId,
      restaurantId,
      callId,
      notifyClient: () => {
        throw new Error("connection lost");
      },
    });
    const added = await functions.addToCart({
      menuId: burgerId,
      quantity: 1,
      selectedModifiers: [],
    });

    assert.equal(added.success, true);
  });

  it("does not tell the model about our servers", async () => {
    const broken = mock.method(menuService, "getAvailableItems", async () => {
      throw new Error("MongoNetworkError: connect ECONNREFUSED 10.0.0.5");
    });
    const logged = mock.method(console, "error", () => {});
    const answer = await run("listMenu");

    broken.mock.restore();
    logged.mock.restore();
    assert.equal(answer.success, false);
    assert.doesNotMatch(answer.message, /ECONNREFUSED|Mongo/);
  });

  /** Written in the background, so that the customer does not wait for it. */
  const waitForCall = async (isWritten: (call: Record<string, unknown>) => boolean) => {
    for (let tries = 0; tries < 50; tries++) {
      const call = await Call.findById(callId).lean().orFail();

      if (isWritten(call)) return call;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }

    assert.fail("the call was not recorded");
  };

  it("records which tools were used", async () => {
    await run("listMenu");
    await run("getCart");

    const call = await waitForCall(({ toolCalls }) => toolCalls === 2);

    assert.equal(call.toolFailures, 0);
  });

  it("counts a failed tool, but not a question back to the customer", async () => {
    await addPizza([]);
    await run("removeFromCart", { cartItemId: "no-such-item" });

    const call = await waitForCall(({ toolCalls }) => toolCalls === 2);

    assert.equal(call.toolFailures, 1);
  });

  it("counts cart changes and links a voice order to the call", async () => {
    await addPizza(small);
    await run("placeOrder", { confirmed: true });

    const call = await waitForCall(
      ({ cartUpdates, orderId }) => cartUpdates === 1 && orderId !== undefined,
    );
    const order = await Order.findOne({ sessionId }).lean().orFail();

    assert.equal(String(call.orderId), String(order._id));
    assert.deepEqual([order.source, String(order.callId)], ["voice", callId]);
  });

  it("marks an order placed on screen as tapped", async () => {
    await addPizza(small);
    const order = await orderService.placeOrder(sessionId);

    assert.deepEqual([order.source, order.callId], ["tap", undefined]);
  });
});
