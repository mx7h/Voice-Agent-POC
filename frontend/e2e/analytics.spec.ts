import { expect, expectSoundPage, test } from "./support/test";

// The test backend knows these admins, see `backend/test/support/server.ts`.
const adminEmail = (name: "boss" | "squatted", project: string) => `${name}-${project}@gmail.com`;

test("analytics open with the admin key", async ({ visitor: { page } }) => {
  const enterKey = async (key: string) => {
    await page.getByLabel("Admin key").fill(key);
    await page.getByRole("button", { name: "Open analytics" }).click();
  };

  await page.goto("/analytics");
  await enterKey("wrong");
  await expect(page.getByText("That key was not accepted.")).toBeVisible();
  await expectSoundPage(page);

  await enterKey("test-admin-key");
  await expect(page.getByText("Total calls")).toBeVisible();
  await expectSoundPage(page);
});

test("admins need no key, until they sign out", async ({ openVisitor }, { project }) => {
  const email = adminEmail("boss", project.name);
  const admin = await openVisitor({ sub: email, email, name: "Boss" });

  await admin.page.goto("/analytics");
  await admin.page.getByRole("button", { name: "Sign in as admin" }).click();
  await admin.continueWithGoogle();
  await expect(admin.page.getByText("Total calls")).toBeVisible();

  await admin.page.goto("/");
  await admin.chooseFromMenu("Analytics");
  await expect(admin.page.getByText("Total calls")).toBeVisible();

  await admin.chooseFromMenu("Sign out");
  await expect(admin.page.getByLabel("Admin key")).toBeVisible();
  await expect(admin.page.getByText("Total calls")).toBeHidden();
});

test("an account with an admin's address is not enough", async ({ openVisitor }, { project }) => {
  const email = adminEmail("squatted", project.name);
  const squatter = await openVisitor();

  await squatter.page.goto("/analytics");
  await squatter.page.getByRole("button", { name: "Sign in as admin" }).click();
  await squatter.register(email);
  await expect(squatter.page.getByText(`${email} is not signed in as an admin`)).toBeVisible();

  const admin = await openVisitor({ sub: email, email, name: "Boss" });
  await admin.page.goto("/analytics");
  await admin.page.getByRole("button", { name: "Sign in as admin" }).click();
  await admin.continueWithGoogle();
  await admin.dialog.getByRole("button", { name: "Start a new account" }).click();
  await expect(admin.page.getByText("Total calls")).toBeVisible();
});
