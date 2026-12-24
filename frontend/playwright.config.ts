import { defineConfig } from "@playwright/test";

const API_URL = "http://127.0.0.1:5055";
const WEBSITE_URL = "http://localhost:8091";

// Browser tests of the website, against the real backend on databases in memory (see
// `backend/test/support/server.ts`).
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 4,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: WEBSITE_URL,
    // An installed browser, such as `msedge`, instead of the Chromium that Playwright downloads.
    channel: process.env.PLAYWRIGHT_CHANNEL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 850 } } },
    {
      name: "phone",
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: [
    {
      command: "npm run test:server",
      cwd: "../backend",
      url: `${API_URL}/api/v1/health`,
      env: { PORT: "5055", WEBSITE_URL, NODE_NO_WARNINGS: "1" },
      timeout: 120_000,
    },
    {
      command: "npm run dev -- --port 8091",
      url: WEBSITE_URL,
      env: { API_URL },
    },
  ],
});
