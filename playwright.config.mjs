/* Run through `npm run test:e2e`, which builds the app, makes its database and
   sets E2E_BASE_URL (scripts/testing/e2e.mjs). */
import { defineConfig } from "@playwright/test";

if (!process.env.E2E_BASE_URL) {
  throw new Error("Run the browser tests with `npm run test:e2e`");
}

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "*.spec.mjs",
  /* The tests share one database and one server. */
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir: "./test-results",
  use: {
    baseURL: process.env.E2E_BASE_URL,
    viewport: { width: 1280, height: 900 },
    /* Shoppers are in India while the server runs on UTC. */
    timezoneId: "Asia/Kolkata",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
