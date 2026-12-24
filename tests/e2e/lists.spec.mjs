/* The standard list screens: search, filters, pages, empty states, on a desktop and a phone. */
import { ACCOUNTS, expect, signInAdmin, signInBusiness, test, typeCode } from "./fixtures.mjs";

const PHONE = { width: 390, height: 844 };
test("business customers: search, filter, pages, add form and opening a row", async ({ page, db }) => {
  const { rows: [store] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [ACCOUNTS.stores.cafe.slug]);
  for (let index = 1; index <= 12; index += 1) {
    const n = String(index).padStart(2, "0");
    await db.query(
      `INSERT INTO customers (id, "tenantId", phone, name, "createdAt") VALUES ($1, $2, $3, $4, $5)`,
      [`e2e-list-${n}`, store.id, `97000000${n}`, `List Person ${n}`, new Date().toISOString()],
    );
  }

  await signInBusiness(page);
  await page.goto("/business/customers");
  await page.getByRole("searchbox", { name: "Search customers" }).fill("List Person");
  await expect(page.getByText("Showing 1 to 10 of 12 customers")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Showing 11 to 12 of 12 customers")).toBeVisible();

  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("combobox", { name: "Filter by status" }).selectOption("inactive");
  await expect(page.getByRole("heading", { name: "No matching customers" })).toBeVisible();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("searchbox", { name: "Search customers" })).toHaveValue("");

  await page.setViewportSize(PHONE);
  await page.getByRole("searchbox", { name: "Search customers" }).fill("List Person 01");
  await expect(page.getByRole("listitem").filter({ hasText: "List Person 01" })).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "List Person 01" }).click();
  await page.waitForURL(/\/business\/customers\/e2e-list-01/);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/business/customers?add=1");
  await expect(page.getByRole("textbox", { name: "Name *" })).toBeVisible();
});

test("platform stores: search, sort, empty result and opening a store", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/platform/stores");
  const search = page.getByRole("searchbox", { name: "Search stores" });
  await expect(page.getByRole("row").filter({ hasText: "Name (A-Z)" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Sort by" }).selectOption("name");
  await search.fill("sunrise");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByRole("row").nth(1).click();
  await expect(page.getByText(ACCOUNTS.stores.cafe.slug).last()).toBeVisible();

  await page.goto("/platform/stores");
  await search.fill("no such store");
  await expect(page.getByRole("heading", { name: "No stores found" })).toBeVisible();
  await page.setViewportSize(PHONE);
  /* Stores are listed newest first, ten to a page, and the other specs add stores of their own - so find this one by name. */
  await search.fill("sunrise");
  await expect(page.getByRole("listitem").filter({ hasText: "Sunrise" })).toBeVisible();
});

test("partner referrals: empty, listed and searched", async ({ page, db }) => {
  await page.goto("/partner/register", { waitUntil: "networkidle" });
  await page.getByRole("textbox", { name: "Your name" }).fill("Lee Lister");
  await page.getByRole("textbox", { name: "Phone number" }).fill("9812300040");
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: "OTP" }).fill(ACCOUNTS.otp);
  await page.getByRole("button", { name: "Verify & register" }).click();
  await expect(page.getByRole("heading", { name: "Application received" })).toBeVisible();
  await db.query(`UPDATE partner_accounts SET status = 'active' WHERE name = 'Lee Lister'`);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await page.getByRole("button", { name: "First time? Sign in with OTP" }).click();
  await page.getByRole("textbox", { name: "Phone number" }).fill("9812300040");
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: "OTP" }).fill(ACCOUNTS.otp);
  await page.getByRole("button", { name: "Verify OTP" }).click();
  await typeCode(page, "Create 4-digit PIN", "5274");
  await typeCode(page, "Confirm PIN", "5274");
  await page.getByRole("button", { name: "Save PIN & sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/partner");

  await page.goto("/partner/referrals");
  await expect(page.getByRole("heading", { name: "No merchants yet" })).toBeVisible();

  const { rows: [account] } = await db.query(`SELECT id FROM partner_accounts WHERE name = 'Lee Lister'`);
  for (const [index, slug] of [ACCOUNTS.stores.cafe.slug, ACCOUNTS.stores.bakery.slug].entries()) {
    const { rows: [store] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [slug]);
    await db.query(
      `INSERT INTO merchant_referrals (id, "tenantId", "accountId", "referralCode", status, "createdAt")
       VALUES ($1, $2, $3, 'LEE01', $4, $5)`,
      [`e2e-ref-${index}`, store.id, account.id, index ? "qualified" : "pending", new Date().toISOString()],
    );
  }
  await page.reload();
  await expect(page.getByRole("row")).toHaveCount(3);
  await page.getByRole("searchbox", { name: "Search referrals" }).fill("royal");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.setViewportSize(PHONE);
});
