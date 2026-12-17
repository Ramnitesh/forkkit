/* The platform admin screens: every tab and dialog opens, and the tables built from data show their rows. */
import * as XLSX from "xlsx";
import { ACCOUNTS, expect, signInAdmin, test } from "./fixtures.mjs";

test("platform analytics: traffic, visitor journeys and store activity", async ({ page, visitor }) => {
  const shopper = await visitor();
  await shopper.goto(`/t/${ACCOUNTS.stores.cafe.slug}?utm_source=instagram`, { waitUntil: "networkidle" });
  await shopper.goto("/pricing", { waitUntil: "networkidle" });

  await signInAdmin(page);
  await page.goto("/platform/analytics", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Traffic", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "14 days" }).click();
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Visitor journeys", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("searchbox", { name: "Search visitors" })).toBeVisible();
  await page.getByRole("row").nth(1).click();
  await expect(page.getByRole("button", { name: "Back to visitors" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Tenant activity" }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("searchbox", { name: "Search stores" })).toBeVisible();
});

test("platform bulk data: an uploaded sheet is previewed in pages", async ({ page }) => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["name", "icon", "order"], ["Test Cakes", "C", 1]]), "Categories");
  const products = Array.from({ length: 12 }, (_, index) => ["Test Cakes", `Test Cake ${index + 1}`, 100]);
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["category", "name", "price"], ...products]), "Products");

  await signInAdmin(page);
  await page.goto("/platform/bulk-data", { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').setInputFiles({
    name: "cakes.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }),
  });
  await expect(page.getByText("Showing 1 to 10 of 12 products")).toBeVisible();
  await expect(page.getByRole("button", { name: "Import Data" })).toBeEnabled();
});

test("platform dialogs and tabs", async ({ page }) => {
  await signInAdmin(page);
  const dialog = page.getByRole("dialog");
  const closed = async () => {
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  };

  for (const [path, name] of [["/platform", "dashboard"], ["/platform/profile", "profile"], ["/platform/audit-log", "audit-log"], ["/platform/feature-requests", "feature-requests"], ["/platform/whatsapp", "whatsapp"]]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading").first()).toBeVisible();
  }

  await page.goto("/platform/team", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add team member" }).click();
  await expect(dialog.getByRole("textbox", { name: "Name" })).toBeVisible();
  await closed();

  await page.goto("/platform/users", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Edit/ }).first().click();
  await expect(dialog.getByRole("textbox", { name: "Name" })).toBeVisible();
  await closed();

  await page.goto("/platform/coupons", { waitUntil: "networkidle" });
  await page.getByRole("textbox", { name: "Code", exact: true }).fill("E2ECODE");
  await page.getByRole("spinbutton", { name: "Discount value" }).fill("10");
  await page.getByRole("button", { name: /Create/ }).click();
  await page.getByRole("row", { name: /E2ECODE/ }).first().getByRole("button", { name: /actions/i }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(dialog).toBeVisible();
  await closed();

  await page.goto("/platform/features", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Edit/ }).first().click();
  await expect(dialog).toBeVisible();
  await closed();

  await page.goto("/platform/partners", { waitUntil: "networkidle" });
  for (const tab of ["Partners", "Teams & Referrals", "Commissions", "Payouts", "Settings"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }

  await page.goto("/platform/stores", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "View" }).first().click();
  await expect(page).toHaveURL(/\/platform\/stores\/[^/]+$/);
  for (const tab of ["Overview", "Users", "Feature Activation History", "Follow-up", "Send Message", "Bulk Data", "Features", "Access", "Activity"]) {
    await page.getByRole("tab", { name: tab }).click();
    await page.waitForLoadState("networkidle");
  }
});

test("platform screens fit a phone", async ({ page }) => {
  await signInAdmin(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const tooWide = [];
  for (const path of ["", "/stores", "/users", "/team", "/whatsapp", "/features", "/feature-requests", "/partners", "/coupons", "/audit-log", "/analytics", "/bulk-data", "/profile"]) {
    await page.goto(`/platform${path}`, { waitUntil: "networkidle" });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (extra > 0) tooWide.push(`/platform${path}: ${extra}px`);
  }
  expect(tooWide).toEqual([]);
});
