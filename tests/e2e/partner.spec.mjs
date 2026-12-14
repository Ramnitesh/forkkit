/* The partner portal: lists show their rows, forms save, the plan dialog opens and pages fit a phone. */
import { ACCOUNTS, expect, test, typeCode } from "./fixtures.mjs";

const PHONE = "9812300050";
const PATHS = ["", "/referrals", "/earnings", "/payouts", "/team", "/settings"];

async function joinAsPartner(page, db) {
  await page.goto("/partner/register", { waitUntil: "networkidle" });
  await page.getByRole("textbox", { name: "Your name" }).fill("Sam Screens");
  await page.getByRole("textbox", { name: "Phone number" }).fill(PHONE);
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: "OTP" }).fill(ACCOUNTS.otp);
  await page.getByRole("button", { name: "Verify & register" }).click();
  await expect(page.getByRole("heading", { name: "Application received" })).toBeVisible();
  await db.query(`UPDATE partner_accounts SET status = 'active' WHERE name = 'Sam Screens'`);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await page.getByRole("button", { name: "First time? Sign in with OTP" }).click();
  await page.getByRole("textbox", { name: "Phone number" }).fill(PHONE);
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: "OTP" }).fill(ACCOUNTS.otp);
  await page.getByRole("button", { name: "Verify OTP" }).click();
  await typeCode(page, "Create 4-digit PIN", "5274");
  await typeCode(page, "Confirm PIN", "5274");
  await page.getByRole("button", { name: "Save PIN & sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/partner");
}

async function seed(db) {
  const { rows: [me] } = await db.query(`SELECT id FROM partner_accounts WHERE name = 'Sam Screens'`);
  const { rows: [cafe] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [ACCOUNTS.stores.cafe.slug]);
  const now = new Date().toISOString();
  for (const [index, status] of ["pending", "qualified", "paid", "reversed"].entries()) {
    await db.query(
      `INSERT INTO commissions (id, "tenantId", "accountId", type, "sourceType", "sourceRequestId", "grossAmount", rate, amount, status, "createdAt")
       VALUES ($1, $2, $3, 'direct', 'feature_request', $1, 1000, 0.4, $4, $5, $6)`,
      [`e2e-com-${index}`, cafe.id, me.id, status === "reversed" ? -400 : 400, status, now],
    );
  }
  await db.query(
    `INSERT INTO payouts (id, "accountId", "periodMonth", amount, status, method, reference, "paidAt", "createdAt")
     VALUES ('e2e-payout', $1, '2026-11', 400, 'paid', 'upi', 'UTR-12345', $2, $2)`,
    [me.id, now],
  );
  await db.query(
    `INSERT INTO partner_accounts (id, phone, name, "accountType", "teamOwnerId", "recruitedBy", "referralCode", status, "createdAt", "updatedAt")
     VALUES ('e2e-agent', '+919812300051', 'Ann Agent', 'agent', $1, $1, 'AGENT1', 'pending_approval', $2, $2)`,
    [me.id, now],
  );
}

test("partner portal screens", async ({ page, db }) => {
  test.setTimeout(180_000);
  await joinAsPartner(page, db);
  await seed(db);

  await page.goto("/partner", { waitUntil: "networkidle" });
  const gotIt = page.getByRole("button", { name: "Got it" });
  if (!(await gotIt.isVisible())) await page.getByRole("button", { name: "How it works" }).click();
  await expect(gotIt).toBeVisible();
  await gotIt.click();
  await expect(gotIt).toHaveCount(0);

  for (const path of PATHS) {
    await page.goto(`/partner${path}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }

  await page.goto("/partner/earnings", { waitUntil: "networkidle" });
  await page.getByRole("row").nth(1).click();
  await expect(page.getByRole("dialog").getByText("Next step:")).toBeVisible();
  await page.getByRole("button", { name: "Close modal" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator("select").selectOption("paid");
  await expect(page.getByRole("cell", { name: /^-?₹-?[0-9,]+$/ })).toHaveCount(1);

  await page.goto("/partner/team", { waitUntil: "networkidle" });
  await page.getByRole("textbox", { name: "Name" }).fill("Nia Newcomer");
  await page.getByRole("textbox", { name: "Phone", exact: true }).fill("9812300052");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Nia Newcomer" })).toBeVisible();

  await page.goto("/partner/settings", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Bank" }).click();
  await expect(page.getByRole("textbox", { name: "IFSC" })).toBeVisible();
  await page.getByRole("button", { name: "UPI" }).click();
  await page.getByRole("textbox", { name: "UPI ID" }).fill("sam@upi");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Payout details saved.")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const tooWide = [];
  for (const path of PATHS) {
    await page.goto(`/partner${path}`, { waitUntil: "networkidle" });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (extra > 0) tooWide.push(`/partner${path}: ${extra}px`);
  }
  expect(tooWide).toEqual([]);
});
