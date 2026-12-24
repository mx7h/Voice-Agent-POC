import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";

import { standInForGoogle, type GoogleAccount } from "./google";
import { Visitor } from "./visitor";

// Refused requests are part of many tests, and there is no voice server.
const EXPECTED_ERRORS = /Failed to load resource|LiveKit|WebSocket/i;

interface Fixtures {
  /** Opens a new browser with nothing in it: another visitor, or another device. */
  openVisitor: (googleAccount?: GoogleAccount) => Promise<Visitor>;
  visitor: Visitor;
}

export const test = base.extend<Fixtures>({
  openVisitor: async ({ browser }, provide) => {
    const errors: string[] = [];
    const contexts: { close: () => Promise<void> }[] = [];

    await provide(async (googleAccount) => {
      const context = await browser.newContext();
      contexts.push(context);
      await standInForGoogle(context, googleAccount);

      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error" && !EXPECTED_ERRORS.test(message.text()))
          errors.push(message.text());
      });
      return new Visitor(page);
    });

    await Promise.all(contexts.map((context) => context.close()));
    expect(errors, "errors in the browser console").toEqual([]);
  },

  visitor: async ({ openVisitor }, provide) => {
    await provide(await openVisitor());
  },
});

/** Checks what every page has to get right: accessible, and nothing wider than the screen. */
export const expectSoundPage = async (page: Page) => {
  // Colours are measured once the messages at the top are gone, and nothing fades in or out.
  await expect(page.locator('[role="status"][aria-live]')).toHaveCount(0);
  await page.waitForFunction(() =>
    document.getAnimations().every(({ playState, effect }) => {
      return playState !== "running" || effect?.getTiming().iterations === Infinity;
    }),
  );

  const { violations } = await new AxeBuilder({ page }).analyze();
  const found = violations.map(({ id, nodes }) => `${id}: ${nodes[0].target.join(" ")}`);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );

  expect(found).toEqual([]);
  expect(overflow).toBeLessThanOrEqual(0);
};

export { expect };
