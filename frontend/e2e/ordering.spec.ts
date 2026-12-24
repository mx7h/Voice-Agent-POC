import { expect, expectSoundPage, test } from "./support/test";

test("restaurants can be searched and filtered", async ({ visitor: { page } }) => {
  const restaurants = page.getByRole("main").getByRole("heading", { level: 2 });
  const search = page.getByRole("searchbox");

  await page.goto("/");
  await expect(restaurants).toHaveCount(4);
  await expect(restaurants.last(), "closed ones come last").toHaveText("Wok & Bowl");
  await expectSoundPage(page);

  await search.fill("tandoor");
  await expect(restaurants).toHaveCount(1);
  await search.fill("zzz");
  await expect(restaurants).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(restaurants).toHaveCount(4);

  await page.getByRole("button", { name: "Pizza" }).click();
  await expect(restaurants).toHaveCount(1);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(restaurants).toHaveCount(4);
});

test("each restaurant has its own menu, and a cart that is remembered", async ({ visitor }) => {
  const { page, cart } = visitor;

  await page.goto("/");
  await page.getByRole("link", { name: /Dosa Junction/ }).click();
  await expect(page.getByText("Butter Chicken")).toBeHidden();
  await page.getByRole("button", { name: "Add Idli Sambar" }).click();
  await expect(cart.getByText("Idli Sambar")).toBeVisible();
  await expectSoundPage(page);

  await page.reload();
  await expect(cart.getByText("Idli Sambar")).toBeVisible();

  await page.getByRole("link", { name: "All restaurants" }).click();
  await page.getByRole("link", { name: /Spice Route/ }).click();
  await expect(cart.getByText("Cart is empty")).toBeVisible();
  await page.getByRole("button", { name: "Add Garlic Naan" }).click();
  await expect(cart.getByText("Garlic Naan")).toBeVisible();

  await page.goto("/r/dosa-junction#cart");
  await expect(cart.getByText("Idli Sambar")).toBeVisible();
  await expect(cart.getByText("Garlic Naan")).toBeHidden();
});

test("an order needs a name and a phone number, which are remembered", async ({
  visitor,
  openVisitor,
}) => {
  const { page, dialog } = visitor;
  const submit = dialog.getByRole("button", { name: "Place order" });

  await visitor.addDish("dosa-junction", "Idli Sambar");
  await page.getByRole("button", { name: "Place order" }).click();
  await dialog.getByLabel("Name").fill("Asha");
  await dialog.getByLabel("Phone number").fill("12");
  await submit.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expectSoundPage(page);

  await dialog.getByLabel("Phone number").fill("99988 87776");
  await submit.click();
  await expect(page.getByText("for Asha")).toBeVisible();
  await expectSoundPage(page);
  await page.reload();
  await expect(page.getByText("for Asha")).toBeVisible();

  const stranger = await openVisitor();
  await stranger.page.goto(page.url());
  await expect(stranger.page.getByText("Sign in to see this order")).toBeVisible();

  await visitor.addDish("spice-route-kitchen", "Garlic Naan");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(dialog.getByLabel("Name")).toHaveValue("Asha");
  await expect(dialog.getByLabel("Phone number")).toHaveValue(/99988 ?87776/);
  await submit.click();
  await expect(page.getByText("for Asha")).toBeVisible();

  await page.getByRole("link", { name: "Orders" }).click();
  await expect(visitor.orders).toHaveCount(2);
  await expect(visitor.orders.first()).toContainText("Spice Route Kitchen");
  await expect(visitor.orders.last()).toContainText("Dosa Junction");
  await expectSoundPage(page);
});

test("a closed restaurant takes no calls and no orders", async ({ visitor }) => {
  await visitor.addDish("wok-and-bowl", "Vegetable Dim Sum");

  await expect(visitor.microphone).toBeDisabled();
  await expect(visitor.page.getByRole("button", { name: "Place order" })).toBeDisabled();
  await expectSoundPage(visitor.page);
});

test("an unknown address says so", async ({ visitor: { page } }) => {
  await page.goto("/r/nope");
  await expect(page.getByText("Restaurant not found")).toBeVisible();
  await expectSoundPage(page);

  await page.goto("/nope");
  await expect(page.getByText("This page doesn't exist.")).toBeVisible();
  await expectSoundPage(page);
});

test("calls are for visitors who signed in, and keep the cart", async ({ visitor }) => {
  const { page, dialog, cart, microphone } = visitor;

  await visitor.addDish("dosa-junction", "Idli Sambar");
  await microphone.click();
  await expect(dialog.getByText("Sign in to order by voice")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(microphone).toBeFocused();

  await microphone.click();
  await visitor.register();
  await expect(page.getByText("Tap to talk to voice agent")).toBeVisible();
  await expect(cart.getByText("Idli Sambar")).toBeVisible();

  // There is no voice server, so the call ends here.
  const token = page.waitForResponse("**/livekit/token/*");
  await microphone.click();
  expect((await token).status()).toBe(200);
  await expect(page.getByText("Connecting to voice agent...")).toBeVisible();
  await expect(page.getByText("Tap to talk to voice agent")).toBeVisible({ timeout: 25_000 });
  await expect(cart.getByText("Idli Sambar")).toBeVisible();
});
