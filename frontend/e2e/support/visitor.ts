import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page } from "@playwright/test";

export const PASSWORD = "a decent pass phrase";

const newEmail = () => `asha-${randomUUID().slice(0, 8)}@gmail.com`;

/** What a visitor sees and does on the website, whatever the test is about. */
export class Visitor {
  readonly email = newEmail();
  readonly dialog: Locator;
  readonly signInButton: Locator;
  readonly accountMenu: Locator;
  readonly cart: Locator;
  readonly microphone: Locator;
  readonly orders: Locator;

  constructor(readonly page: Page) {
    this.dialog = page.getByRole("dialog");
    this.signInButton = page.getByRole("banner").getByRole("button", { name: "Sign in" });
    this.accountMenu = page.getByRole("button", { name: /^Account menu/ });
    this.cart = page.locator("#cart");
    this.microphone = page.getByRole("button", { name: "Start voice session" });
    this.orders = page.getByRole("main").getByRole("listitem");
  }

  /** Creates an account from the sign-in dialog, opened first if necessary. */
  async register(email = this.email, password = PASSWORD) {
    if (!(await this.dialog.isVisible())) await this.signInButton.click();

    await this.dialog.getByRole("button", { name: "Create an account" }).click();
    await this.dialog.getByLabel("Name").fill("Asha");
    await this.fillLogin(email, password);
    await this.dialog.getByRole("button", { name: "Create account" }).click();
    await expect(this.accountMenu).toBeVisible();
  }

  /** Signs in from the dialog, which is opened first if necessary. */
  async signIn(email = this.email, password = PASSWORD) {
    if (!(await this.dialog.isVisible())) await this.signInButton.click();

    await this.fillLogin(email, password);
    await this.dialog.getByRole("button", { name: "Sign in", exact: true }).click();
  }

  async continueWithGoogle() {
    await this.dialog.getByRole("button", { name: "Continue with Google" }).click();
  }

  async chooseFromMenu(item: string) {
    // The menu of the last choice can still be closing, and a click then only finishes that.
    await expect(this.page.getByRole("menu")).toHaveCount(0);
    await this.accountMenu.click();
    await this.page.getByRole("menuitem", { name: item }).click();
  }

  async addDish(restaurant: string, dish: string) {
    await this.page.goto(`/r/${restaurant}`);
    await this.page.getByRole("button", { name: `Add ${dish}` }).click();
    await expect(this.cart.getByText(dish)).toBeVisible();
  }

  /** Orders what is in the cart, and ends on the page of the order. */
  async placeOrder({ name = "Asha", phone = "9998887776" } = {}) {
    await this.page.getByRole("button", { name: "Place order" }).click();
    await this.dialog.getByLabel("Name").fill(name);
    await this.dialog.getByLabel("Phone number").fill(phone);
    await this.dialog.getByRole("button", { name: "Place order" }).click();
    await this.page.waitForURL(/\/order\//);
    await expect(this.page.getByText(`for ${name}`)).toBeVisible();
  }

  /** Changing the password on another device ends the login here. */
  async loseLogin(currentPassword = PASSWORD, newPassword = `${PASSWORD} 2`) {
    const elsewhere = await this.page.context().browser()?.newContext();
    const login = { email: this.email, password: currentPassword };

    await elsewhere?.request.post("/api/v1/auth/login", { data: login });
    const answer = await elsewhere?.request.post("/api/v1/auth/password", {
      data: { currentPassword, newPassword },
    });

    expect(answer?.status()).toBe(200);
    await elsewhere?.close();
    return newPassword;
  }

  private async fillLogin(email: string, password: string) {
    await this.dialog.getByLabel("Email address").fill(email);
    await this.dialog.getByLabel("Password", { exact: true }).fill(password);
  }
}
