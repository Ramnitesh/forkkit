/*
 * What every browser test shares: no requests leave the machine, and a page
 * that crashes, logs an error or gets a server error fails the test.
 */
import { test as base, expect } from "@playwright/test";
import pg from "pg";
import { ACCOUNTS } from "./accounts.mjs";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/* The browser already reports a failed request; status codes are checked below. */
const IGNORED_CONSOLE = [/Failed to load resource/, /ERR_FAILED/];

async function watch(context, problems) {
  await context.route("**/*", (route) =>
    LOCAL_HOSTS.has(new URL(route.request().url()).hostname) ? route.continue() : route.abort(),
  );
  /*
   * The dashboard and the storefront each keep one notification stream open for as long as a page is
   * shown, so the network never goes idle and `waitUntil: "networkidle"` times
   * out. Refuse it: the page retries quietly every few seconds, and unlike a
   * stream that ends normally it does not reload the feed on each retry.
   */
  await context.route(/\/api\/(business|customer)\/notifications\/stream/, (route) => route.abort());
  context.on("page", (page) => {
    const where = () => new URL(page.url()).pathname;
    page.on("pageerror", (error) => problems.push(`${where()} crashed: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      if (!IGNORED_CONSOLE.some((pattern) => pattern.test(text))) problems.push(`${where()} console: ${text}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 500) problems.push(`${response.status()} ${response.url()}`);
    });
  });
}

export const test = base.extend({
  problems: [
    async ({}, use) => {
      const problems = [];
      await use(problems);
      expect(problems, "errors seen in the browser").toEqual([]);
    },
    { auto: true },
  ],

  context: async ({ context, problems }, use) => {
    await watch(context, problems);
    await use(context);
  },

  /* A second, separately signed-in browser: `const shop = await visitor()`. */
  visitor: async ({ browser, contextOptions, baseURL, viewport, timezoneId, problems }, use) => {
    const opened = [];
    await use(async () => {
      const context = await browser.newContext({ ...contextOptions, baseURL, viewport, timezoneId });
      await watch(context, problems);
      opened.push(context);
      return context.newPage();
    });
    for (const context of opened) await context.close();
  },

  db: async ({}, use) => {
    const client = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL });
    await client.connect();
    await use(client);
    await client.end();
  },
});

export { ACCOUNTS, expect };

export async function typeCode(page, label, code) {
  for (const [index, digit] of [...code].entries()) {
    await page.getByRole("textbox", { name: `${label}, digit ${index + 1}` }).fill(digit);
  }
}

export async function signInBusiness(page, account = ACCOUNTS.stores.cafe) {
  await page.goto("/business/login");
  await page.getByRole("textbox", { name: "Mobile number" }).fill(account.phone);
  await typeCode(page, "4-digit PIN", account.pin);
  await page.getByRole("button", { name: "Sign in with PIN" }).click();
  await page.waitForURL((url) => url.pathname === "/business");
}

export async function signInAdmin(page) {
  await page.goto("/platform/login");
  await page.getByRole("textbox", { name: "Mobile number" }).fill(ACCOUNTS.admin.phone);
  await typeCode(page, "4-digit PIN", ACCOUNTS.admin.pin);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/login"));
}

/* Adds the first dish to the cart and orders it as a new customer. */
export async function placeOrder(page, { slug, phone, name }) {
  await page.goto(`/t/${slug}/order`);
  await page.getByRole("button", { name: /^add/i }).first().click();
  await page.goto(`/t/${slug}/cart`);
  await page.getByRole("button", { name: /^Order Now/ }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Mobile number" }).fill(phone);
  await dialog.getByRole("button", { name: "Send OTP" }).click();
  await dialog.getByRole("textbox", { name: "6-digit OTP" }).fill(ACCOUNTS.otp);
  await dialog.getByRole("button", { name: "Verify & continue" }).click();
  await dialog.getByRole("textbox", { name: "Name" }).fill(name);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL((url) => url.pathname === `/t/${slug}/account`);
  await expect(page.getByRole("button", { name: /^Open order/ }).first()).toBeVisible();
}
