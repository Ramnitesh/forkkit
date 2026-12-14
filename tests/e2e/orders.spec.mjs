/* A shopper orders and the business handles it. Notifications arrive by web
   push only, so the test plays the service worker's message itself. */
import { ACCOUNTS, expect, placeOrder, signInBusiness, test } from "./fixtures.mjs";

const { slug } = ACCOUNTS.stores.cafe;

const push = (page, forCustomer) =>
  page.evaluate((forCustomer) => {
    navigator.serviceWorker.dispatchEvent(
      new MessageEvent("message", { data: { type: "indocia:push", forCustomer } }),
    );
  }, forCustomer);

const notificationCalls = (page) => {
  const calls = [];
  page.on("request", (request) => {
    if (request.method() === "GET" && /\/notifications(\?|$)/.test(request.url())) calls.push(request.url());
  });
  return calls;
};

test("order: placed, shown on refresh and on push, moved on, seen by the shopper", async ({ page, visitor }) => {
  test.setTimeout(120_000);
  await signInBusiness(page);
  await page.goto("/business/orders", { waitUntil: "networkidle" });
  await expect(page.getByRole("status").filter({ hasText: "Live alerts are off" })).toBeVisible();

  const shopper = await visitor();
  await placeOrder(shopper, { slug, phone: "9812300001", name: "Asha Tester" });

  /* Nothing reloads by itself. */
  const row = page.getByRole("row", { name: /Asha Tester/ });
  await page.waitForTimeout(5_000);
  await expect(row).toHaveCount(0);

  await page.getByTitle("Refresh records").click();
  await expect(row).toBeVisible();

  await push(page, false);
  await expect(page.getByRole("button", { name: /Notifications \(1 unread\)/ })).toBeVisible();
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("button", { name: /^Open notification: Asha Tester.*New online order/ })).toBeVisible();
  await page.getByRole("button", { name: "Mark all read" }).click();
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();

  await page.goto("/business/orders", { waitUntil: "networkidle" });
  await row.click();
  await page.getByRole("button", { name: /Current order status: Pending/ }).click();
  const statusDialog = page.getByRole("dialog", { name: "Update Order Status" });
  await statusDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: /Confirmed|Accepted|Preparing/ }).first().click();
  await statusDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: /Current order status: Pending/ })).toHaveCount(0);

  await shopper.reload({ waitUntil: "networkidle" });
  await expect(shopper.getByRole("main")).toContainText(/Confirmed|Accepted|Preparing/);
});

test("notifications are not requested again while a page sits idle", async ({ page, visitor }) => {
  await signInBusiness(page);
  const dashboard = notificationCalls(page);
  await page.goto("/business/orders", { waitUntil: "networkidle" });

  const shopper = await visitor();
  await placeOrder(shopper, { slug, phone: "9812300003", name: "Ravi Idle" });
  await shopper.waitForLoadState("networkidle");
  const storefront = notificationCalls(shopper);

  const before = dashboard.length;
  expect(before, "loads once or twice when the page opens").toBeLessThanOrEqual(2);
  for (const current of [page, shopper]) {
    await current.evaluate(() => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  await page.waitForTimeout(15_000);
  expect(dashboard.length).toBe(before);
  expect(storefront).toEqual([]);
});

test("the Today filter keeps an order placed today", async ({ page, visitor }) => {
  const shopper = await visitor();
  await placeOrder(shopper, { slug, phone: "9812300004", name: "Tara Today" });

  await signInBusiness(page);
  await page.goto("/business/orders", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("combobox").filter({ hasText: "All time" }).click();
  const filtered = page.waitForResponse((response) => /\/api\/.*orders.*from=/.test(response.url()));
  await page.getByRole("option", { name: "Today" }).click();
  expect((await filtered).status()).toBe(200);
  await expect(page.getByRole("row", { name: /Tara Today/ })).toBeVisible();
});

test("the server prices the order, not the shopper", async ({ page, db }) => {
  /* Send a price of one paisa with the order. */
  let tampered = 0;
  const cheapen = (value) => {
    if (Array.isArray(value)) return value.map(cheapen);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => {
        if (/^(price|unitPrice|subtotal|total)$/i.test(key)) {
          tampered += 1;
          return [key, 0.01];
        }
        return [key, cheapen(inner)];
      }),
    );
  };
  await page.route(/\/api\/checkout/, (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    return route.continue({ postData: JSON.stringify(cheapen(request.postDataJSON())) });
  });

  await placeOrder(page, { slug, phone: "9812300005", name: "Price Check" });
  expect(tampered, "the order carried prices to change").toBeGreaterThan(0);

  const { rows: orders } = await db.query(`SELECT total, items FROM orders WHERE customer::text LIKE '%Price Check%'`);
  expect(orders).toHaveLength(1);
  const items = typeof orders[0].items === "string" ? JSON.parse(orders[0].items) : orders[0].items;
  const { rows: products } = await db.query(
    `SELECT p.price FROM products p JOIN tenants t ON t.id = p."tenantId" WHERE t.slug = $1 AND p.name = $2`,
    [slug, items[0].name],
  );
  expect(Number(orders[0].total)).toBe(Number(products[0].price));
});
