import { expect, expectSoundPage, test } from "./support/test";
import { PASSWORD } from "./support/visitor";

const NEW_PASSWORD = "another fine phrase";

test("an order placed as a guest joins the new account", async ({ visitor }) => {
  const { page, dialog } = visitor;
  const googleRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("accounts.google.com")) googleRequests.push(request.url());
  });

  await visitor.addDish("dosa-junction", "Idli Sambar");
  await visitor.placeOrder();
  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByText("Orders placed from this browser")).toBeVisible();
  await expect(visitor.orders).toHaveCount(1);
  expect(googleRequests, "Google only hears of visitors who sign in").toEqual([]);

  await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  await expect(dialog.getByText("Sign in to see all your orders.")).toBeVisible();
  await expect(dialog.getByText("Continue with Google")).toBeVisible();
  await expect(dialog, "no field, or a phone would open its keyboard").toBeFocused();
  await expectSoundPage(page);

  await visitor.register();
  await expect(page.getByText("Orders of your account")).toBeVisible();
  await expect(visitor.orders).toHaveCount(1);
});

test("a password that is easy to guess is refused", async ({ visitor }) => {
  const { page, dialog } = visitor;
  const password = dialog.getByLabel("Password", { exact: true });

  await page.goto("/");
  await visitor.signInButton.click();
  await dialog.getByRole("button", { name: "Create an account" }).click();
  await dialog.getByLabel("Name").fill("Asha");
  await dialog.getByLabel("Email address").fill(visitor.email);
  await password.fill("password123");
  await dialog.getByRole("button", { name: "Show characters" }).click();
  await expect(password).toHaveAttribute("type", "text");

  await dialog.getByRole("button", { name: "Create account" }).click();
  await expect(dialog.getByRole("alert")).toContainText("too easy");
  await expectSoundPage(page);

  await password.fill(PASSWORD);
  await dialog.getByRole("button", { name: "Create account" }).click();
  await expect(visitor.accountMenu).toBeVisible();
});

test("a login outlives a refresh, and scripts cannot read it", async ({ visitor }) => {
  const { page } = visitor;

  await page.goto("/");
  await visitor.register();
  await page.reload();
  await expect(visitor.accountMenu).toBeVisible();

  const readable = await page.evaluate(() =>
    [document.cookie, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].join(),
  );
  expect(readable).toBe(",{},{}");

  await visitor.accountMenu.click();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Analytics" })).toBeHidden();
});

test("orders and details are there on another device", async ({ visitor, openVisitor }) => {
  await visitor.page.goto("/");
  await visitor.register();
  await visitor.addDish("dosa-junction", "Idli Sambar");
  await visitor.placeOrder();

  const elsewhere = await openVisitor();
  await elsewhere.page.goto(visitor.page.url());
  await expect(elsewhere.page.getByText("Sign in to see this order")).toBeVisible();
  await elsewhere.signIn(visitor.email, "not the password");
  await expect(elsewhere.dialog.getByRole("alert")).toContainText("not right");
  await elsewhere.signIn(visitor.email);
  await expect(elsewhere.page.getByText("for Asha")).toBeVisible();

  await elsewhere.addDish("spice-route-kitchen", "Garlic Naan");
  await elsewhere.page.getByRole("button", { name: "Place order" }).click();
  await expect(elsewhere.dialog.getByLabel("Name")).toHaveValue("Asha");
  await expect(elsewhere.dialog.getByLabel("Phone number")).toHaveValue("9998887776");
});

test("a new password signs out the other devices only", async ({ visitor, openVisitor }) => {
  const { page } = visitor;
  const change = page.getByRole("button", { name: "Change password" });

  await page.goto("/");
  await visitor.register();
  const elsewhere = await openVisitor();
  await elsewhere.page.goto("/");
  await elsewhere.signIn(visitor.email);
  await expect(elsewhere.accountMenu).toBeVisible();

  await visitor.chooseFromMenu("Account");
  await page.getByLabel("Current password").fill("wrong one");
  await page.getByLabel("New password").fill(NEW_PASSWORD);
  await change.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("current password");
  await expect(visitor.accountMenu, "a wrong password is no ended login").toBeVisible();
  await expectSoundPage(page);

  await page.getByLabel("Current password").fill(PASSWORD);
  await change.click();
  await expect(page.getByText("Password changed")).toBeVisible();
  await page.reload();
  await expect(visitor.accountMenu).toBeVisible();

  await elsewhere.page.reload();
  await expect(elsewhere.signInButton).toBeVisible();
});

test("signing out leaves nothing behind", async ({ visitor }) => {
  const { page } = visitor;

  await page.goto("/");
  await visitor.register();
  await visitor.addDish("dosa-junction", "Idli Sambar");
  await visitor.placeOrder();
  await visitor.addDish("spice-route-kitchen", "Garlic Naan");
  await visitor.chooseFromMenu("Sign out");
  await expect(visitor.cart.getByText("Cart is empty")).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await expect(visitor.dialog, "nobody is asked to sign in again").toBeHidden();

  await page.goto("/orders");
  await expect(page.getByText("No orders yet")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByText("You are not signed in")).toBeVisible();
  await expectSoundPage(page);
});

test("Google is connected to an existing account with its password", async ({
  visitor,
  openVisitor,
}) => {
  await visitor.page.goto("/");
  await visitor.register();
  await visitor.addDish("dosa-junction", "Idli Sambar");
  await visitor.placeOrder();

  const { email } = visitor;
  const withGoogle = await openVisitor({ sub: email, email, name: "Asha G" });
  const { page, dialog } = withGoogle;
  const connect = async (password: string) => {
    await dialog.getByLabel("Password", { exact: true }).fill(password);
    await dialog.getByRole("button", { name: "Connect Google" }).click();
  };

  await page.goto("/");
  await withGoogle.signInButton.click();
  await withGoogle.continueWithGoogle();
  await expect(dialog.getByText("You already have an account")).toBeVisible();
  await expectSoundPage(page);
  await connect("not the password");
  await expect(dialog.getByRole("alert")).toContainText("password is not right");
  await connect(PASSWORD);
  await expect(withGoogle.accountMenu).toBeVisible();

  await page.goto("/orders");
  await expect(withGoogle.orders).toHaveCount(1);
  await page.goto("/account");
  await expect(page.getByText("Google", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Change password" })).toBeHidden();

  const elsewhere = await openVisitor();
  await elsewhere.page.goto("/");
  await elsewhere.signIn(email, PASSWORD);
  await expect(elsewhere.dialog.getByRole("alert")).toBeVisible();
  await expect(elsewhere.accountMenu).toBeHidden();
});

test("a blocked Google script does not get in the way", async ({ visitor }) => {
  await visitor.page.route("https://accounts.google.com/**", (route) => route.abort());
  await visitor.page.goto("/");
  await visitor.signInButton.click();
  await expect(visitor.dialog.getByText("Google sign-in could not be loaded")).toBeVisible();
  await visitor.register();
});

test("the header and the dialog fit on narrow phones", async ({ visitor }) => {
  const { page } = visitor;
  await visitor.addDish("dosa-junction", "Idli Sambar");

  for (const width of [412, 360, 320]) {
    await page.setViewportSize({ width, height: 640 });
    for (const control of await page.getByRole("banner").locator("a, button").all()) {
      if (await control.isVisible()) await expect(control).toBeInViewport({ ratio: 1 });
    }
    await expectSoundPage(page);
  }

  await visitor.signInButton.click();
  await expect(visitor.dialog.getByText("Continue with Google")).toBeVisible();
  await expectSoundPage(page);
});
