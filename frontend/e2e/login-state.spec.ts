import type { Page } from "@playwright/test";

import { expect, test } from "./support/test";

const ENDED = "Your sign-in has ended. Please sign in again.";

// A message at the top of the page fades away after a while, so there is no waiting for the count.
const expectSaidOnce = async (page: Page) => {
  await page.waitForTimeout(500);
  expect(await page.getByText(ENDED).count()).toBe(1);
};

test.describe("while the server does not answer", () => {
  test("nobody is taken for a guest, and the page recovers by itself", async ({ visitor }) => {
    const { page } = visitor;
    let isAsleep = true;

    await page.goto("/");
    await visitor.register();
    await page.route("**/api/v1/**", (route) =>
      isAsleep ? route.fulfill({ status: 502 }) : route.continue(),
    );
    await page.goto("/orders");

    await expect(page.getByText("The server is not answering yet. Trying again...")).toBeVisible();
    await expect(visitor.signInButton).toBeHidden();

    isAsleep = false;
    await expect(visitor.accountMenu).toBeVisible();
    await expect(page.getByText("Orders of your account")).toBeVisible();
  });

  test("a guest can continue with Google once it does", async ({ visitor }) => {
    const { page } = visitor;
    let isAsleep = true;

    await page.route("**/api/v1/auth/me", (route) => (isAsleep ? route.abort() : route.continue()));
    await page.goto("/r/dosa-junction");
    await expect(page.getByRole("button", { name: "Add Masala Dosa" })).toBeVisible();
    await expect(visitor.microphone).toBeDisabled();

    isAsleep = false;
    await visitor.signInButton.click();
    await expect(visitor.dialog.getByText("Continue with Google")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(visitor.microphone).toBeEnabled();
  });
});

test.describe("a login that ends while the page is open", () => {
  test("is noticed on the orders page", async ({ visitor }) => {
    const { page } = visitor;

    await page.goto("/");
    await visitor.register();
    await visitor.addDish("dosa-junction", "Idli Sambar");
    await visitor.placeOrder();
    const newPassword = await visitor.loseLogin();

    await page.getByRole("link", { name: "Orders" }).click();
    await expect(visitor.dialog.getByText(ENDED)).toBeVisible();
    await expect(page.getByText("Could not load orders")).toBeHidden();

    await visitor.signIn(visitor.email, newPassword);
    await expect(visitor.accountMenu).toBeVisible();
    await expect(visitor.orders).toHaveCount(1);
  });

  test("does not cost the cart", async ({ visitor }) => {
    await visitor.page.goto("/");
    await visitor.register();
    await visitor.addDish("dosa-junction", "Idli Sambar");
    const newPassword = await visitor.loseLogin();
    const addMore = visitor.page.getByRole("button", { name: "Add Idli Sambar" });

    await addMore.click();
    await expect(visitor.dialog.getByText(ENDED)).toBeVisible();
    await expectSaidOnce(visitor.page);
    await visitor.signIn(visitor.email, newPassword);
    await expect(visitor.accountMenu).toBeVisible();

    await addMore.click();
    await expect(visitor.cart.getByText("2× Idli Sambar")).toBeVisible();
  });

  test("does not cost an order that is being placed", async ({ visitor }) => {
    const { page, dialog } = visitor;
    const submit = dialog.getByRole("button", { name: "Place order" });

    await page.goto("/");
    await visitor.register();
    await visitor.addDish("dosa-junction", "Idli Sambar");
    await page.getByRole("button", { name: "Place order" }).click();
    await dialog.getByLabel("Phone number").fill("9998887776");
    const newPassword = await visitor.loseLogin();

    await submit.click();
    await expect(dialog.getByText(ENDED)).toBeVisible();
    await visitor.signIn(visitor.email, newPassword);
    await expect(dialog.getByLabel("Phone number")).toHaveValue("9998887776");
    await submit.click();
    await expect(page.getByText("for Asha")).toBeVisible();
  });

  test("is noticed when starting a call", async ({ visitor }) => {
    await visitor.page.goto("/r/dosa-junction");
    await visitor.register();
    await visitor.loseLogin();

    await visitor.microphone.click();
    await expect(visitor.dialog.getByText(ENDED)).toBeVisible();
    await expectSaidOnce(visitor.page);
    await visitor.page.keyboard.press("Escape");
    await expect(visitor.signInButton).toBeVisible();
    await expect(visitor.page.getByText("Sign in to order by voice")).toBeVisible();
  });

  test("leaves a hint on the page of an order", async ({ visitor }) => {
    await visitor.page.goto("/");
    await visitor.register();
    await visitor.addDish("dosa-junction", "Idli Sambar");
    await visitor.placeOrder();
    const newPassword = await visitor.loseLogin();

    await visitor.page.reload();
    await expect(visitor.page.getByText("Sign in to see this order")).toBeVisible();
    await visitor.signIn(visitor.email, newPassword);
    await expect(visitor.page.getByText("for Asha")).toBeVisible();
  });
});

test("nobody is signed out while the server does not say who they are", async ({ visitor }) => {
  const { page } = visitor;

  await page.goto("/orders");
  await visitor.register();
  await visitor.loseLogin();
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 404 }));

  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Could not load orders")).toBeVisible();
  await expect(visitor.accountMenu).toBeVisible();
  await expect(visitor.dialog).toBeHidden();
});

test("signing out just before the login is found to have ended is the last word", async ({
  visitor,
}) => {
  const { page } = visitor;
  let answer = () => {};
  const isAnswered = new Promise<void>((resolve) => (answer = resolve));

  await page.goto("/orders");
  await visitor.register();
  await visitor.loseLogin();
  await page.route("**/api/v1/auth/me", async (route) => {
    await isAnswered;
    await route.continue();
  });

  const check = page.waitForRequest("**/api/v1/auth/me");
  await page.getByRole("button", { name: "Refresh" }).click();
  await check;
  await visitor.chooseFromMenu("Sign out");
  await expect(visitor.signInButton).toBeVisible();

  const answered = page.waitForResponse("**/api/v1/auth/me");
  answer();
  await answered;
  await expect(page.getByText("No orders yet")).toBeVisible();
  await expect(visitor.dialog).toBeHidden();
});

test("orders that arrive after signing out are not shown", async ({ visitor }) => {
  const { page } = visitor;
  let answer = () => {};
  const isAnswered = new Promise<void>((resolve) => (answer = resolve));

  await page.goto("/");
  await visitor.register();
  await visitor.addDish("dosa-junction", "Idli Sambar");
  await visitor.placeOrder();
  await page.route("**/api/v1/me/orders", async (route) => {
    const response = await route.fetch();
    await isAnswered;
    await route.fulfill({ response });
  });

  await page.getByRole("link", { name: "Orders" }).click();
  await visitor.chooseFromMenu("Sign out");
  await expect(page.getByText("No orders yet")).toBeVisible();

  const answered = page.waitForResponse("**/api/v1/me/orders");
  answer();
  await answered;
  await page.waitForTimeout(500);
  await expect(visitor.orders).toHaveCount(0);
});

test("something that does not exist does not sign anybody out", async ({ visitor }) => {
  await visitor.page.goto("/");
  await visitor.register();

  await visitor.page.goto(`/order/${"f".repeat(24)}`);
  await expect(visitor.page.getByText("Order not found")).toBeVisible();
  await expect(visitor.accountMenu).toBeVisible();
  await expect(visitor.dialog).toBeHidden();
});
