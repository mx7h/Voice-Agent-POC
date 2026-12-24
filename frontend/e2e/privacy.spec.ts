import { expect, expectSoundPage, test } from "./support/test";

const heading = { level: 1, name: "Privacy" } as const;

test("says what is kept of a call, next to the microphone", async ({ visitor: { page } }) => {
  await page.goto("/r/dosa-junction");
  await page.getByRole("link", { name: "How calls are handled" }).click();

  await expect(page.getByRole("heading", heading)).toBeVisible();
  await expect(page.getByText("deleted after 90 days")).toBeVisible();
  await expectSoundPage(page);
});

test("is linked from the foot of every page, without signing in", async ({ visitor: { page } }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();

  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", heading)).toBeVisible();
});
