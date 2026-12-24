/* The merchant screens: the dialogs and tabs open, lists show their rows, and pages fit a phone. */
import { ACCOUNTS, expect, signInBusiness, test } from "./fixtures.mjs";

async function seed(db) {
  const { rows: [cafe] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [ACCOUNTS.stores.cafe.slug]);
  const now = new Date().toISOString();
  await db.query(
    `INSERT INTO inventory_items (id, "tenantId", name, sku, unit, "stockQty", "lowStockThreshold", "createdAt")
     VALUES ('e2e-flour', $1, 'Flour', 'FL-1', 'kg', 2, 5, $2) ON CONFLICT (id) DO NOTHING`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO outlets (id, "tenantId", name, address, "createdAt")
     VALUES ('e2e-outlet', $1, 'Station Road', '12 Station Road', $2) ON CONFLICT (id) DO NOTHING`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, "walletBalance", "createdAt")
     VALUES ('e2e-wallet', $1, '9111111111', 'Wallet Customer', 250, $2) ON CONFLICT (id) DO NOTHING`,
    [cafe.id, now],
  );
}

test("business dialogs and tabs", async ({ page, db }) => {
  test.setTimeout(180_000);
  await seed(db);
  await signInBusiness(page);
  const dialog = page.getByRole("dialog");
  const closed = async () => {
    await expect(dialog).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Escape");
    if (await dialog.count()) await dialog.getByRole("button", { name: /close|cancel/i }).first().click();
    await expect(dialog).toHaveCount(0);
  };

  await page.goto("/business", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Share QR" }).click();
  await closed();
  await page.getByRole("button", { name: "Google reviews" }).click();
  await closed();

  await page.goto("/business/inventory", { waitUntil: "networkidle" });
  await expect(page.getByRole("cell", { name: /Flour/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "New Item" }).click();
  await closed();
  await page.getByRole("row", { name: /Flour/ }).first().getByRole("button", { name: /actions/i }).click();
  await page.getByRole("menuitem", { name: "Adjust" }).click();
  await closed();

  await page.goto("/business/outlets", { waitUntil: "networkidle" });
  await expect(page.getByRole("cell", { name: /Station Road/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Add outlet" }).click();
  await closed();
  /* A row with up to three actions shows them as icon buttons, with no menu. */
  await page.getByRole("row", { name: /Station Road/ }).first().getByRole("button", { name: "Edit" }).click();
  await closed();

  await page.goto("/business/wallet", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Adjust", exact: true }).first().click();
  await closed();

  await page.goto("/business/marketing", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Create Advertisement" }).first().click();
  await closed();

  await page.goto("/business/team", { waitUntil: "networkidle" });
  for (const tab of ["Members & Roles", "Shifts", "Attendance", "Settings"]) {
    await page.getByRole("tab", { name: tab }).click();
    await page.waitForLoadState("networkidle");
  }
  await page.getByRole("tab", { name: "Members & Roles" }).click();
  await page.getByRole("button", { name: "New Member" }).click();
  await closed();

  await page.goto("/business/settings", { waitUntil: "networkidle" });
  const sections = page.getByRole("navigation", { name: "Settings sections" });
  for (const section of ["Business details", "Storefront look", "Orders & delivery", "Cart & checkout", "Opening hours", "Payments", "Tax & invoices", "Messages", "Order statuses", "My profile"]) {
    await sections.getByRole("button", { name: new RegExp(`^${section}`) }).click();
    await expect(page.getByRole("heading", { level: 2, name: section })).toBeVisible();
    await page.waitForLoadState("networkidle");
  }

  await page.goto("/business/orders", { waitUntil: "networkidle" });
});

test("business screens fit a phone", async ({ page, db }) => {
  await seed(db);
  await signInBusiness(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const tooWide = [];
  for (const path of ["", "/orders", "/customers", "/wallet", "/coupons", "/membership", "/marketing", "/inventory", "/invoices", "/returns", "/outlets", "/resources", "/team", "/features", "/activity", "/settings"]) {
    await page.goto(`/business${path}`, { waitUntil: "networkidle" });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (extra > 0) tooWide.push(`/business${path}: ${extra}px`);
  }
  expect(tooWide).toEqual([]);
});
