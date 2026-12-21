/* Booking a table, opening a new business, adding a product and joining as a partner. */
import { ACCOUNTS, expect, signInBusiness, test, typeCode } from "./fixtures.mjs";

const { slug } = ACCOUNTS.stores.cafe;

async function verifyPhone(dialog) {
  await dialog.getByRole("button", { name: "Send OTP" }).click();
  await dialog.getByRole("textbox", { name: "6-digit OTP" }).fill(ACCOUNTS.otp);
  await dialog.getByRole("button", { name: "Verify & continue" }).click();
}

/* Books the only table for the first free time tomorrow; returns that time. */
async function chooseSlot(page, phone) {
  await page.goto(`/t/${slug}/booking`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Tomorrow/ }).click();
  const slot = page.getByRole("button", { name: /Available$/ }).first();
  const time = (await slot.innerText()).split("\n")[0].trim();
  await slot.click();
  await page.getByRole("textbox", { name: "Phone number" }).fill(phone);
  await page.getByRole("button", { name: "Window Table" }).click();
  return time;
}

test("a table can be booked once for a time, and keeps the chosen time", async ({ page, visitor, db }) => {
  const time = await chooseSlot(page, "9812300010");
  await page.getByRole("button", { name: "Confirm Booking" }).click();
  const dialog = page.getByRole("dialog");
  await verifyPhone(dialog);
  await dialog.getByRole("textbox", { name: "Name" }).fill("Bina Booker");
  await dialog.getByRole("button", { name: "Continue" }).click();

  const bookings = () => db.query(`SELECT * FROM bookings WHERE "resourceId" = 'e2e-table'`);
  await expect.poll(async () => (await bookings()).rows.length).toBe(1);
  const [, hour, minute, half] = time.match(/(\d+):(\d+) (am|pm)/);
  const clock = `${String((Number(hour) % 12) + (half === "pm" ? 12 : 0)).padStart(2, "0")}:${minute}`;
  expect((await bookings()).rows[0].scheduledAt).toContain(`T${clock}`);

  /* A second shopper no longer finds that time free for this table. */
  const other = await visitor();
  await other.goto(`/t/${slug}/booking`, { waitUntil: "networkidle" });
  await other.getByRole("button", { name: /^Tomorrow/ }).click();
  await other.getByRole("button", { name: "Window Table" }).click();
  await expect(other.getByRole("button", { name: /Available$/ }).first()).toBeVisible();
  await expect(other.getByRole("button", { name: `${time} Available` })).toHaveCount(0);
});

test("a new café can sign up and gets a café catalogue", async ({ page, db }) => {
  await page.goto("/signup", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Food & Beverage/ }).click();
  await page.getByRole("button", { name: "Cafés" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("textbox", { name: /^Business name/ }).fill("Test Roastery");
  await page.getByRole("textbox", { name: /^Create business link/ }).fill("test-roastery");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("textbox", { name: "Phone number" }).fill("9812300020");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("textbox", { name: "Your name" }).fill("Nia Owner");
  await page.getByRole("textbox", { name: "Phone number" }).fill("9812300020");
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: /digit 1/i }).click();
  await page.keyboard.type(ACCOUNTS.otp);
  await page.getByRole("button", { name: /verify|create/i }).first().click();

  const names = async () =>
    (
      await db.query(
        `SELECT p.name FROM products p JOIN tenants t ON t.id = p."tenantId" WHERE t.slug = 'test-roastery'`,
      )
    ).rows.map((row) => row.name);
  await expect.poll(async () => (await names()).length, { timeout: 20_000 }).toBeGreaterThan(0);
  expect((await names()).join(", ")).toMatch(/coffee|latte|cappuccino|espresso|chai|tea/i);

  await page.goto("/t/test-roastery");
  await expect(page.getByRole("link", { name: /Test Roastery/ }).first()).toBeVisible();
});

test("a product added in the dashboard is on sale in the storefront", async ({ page, visitor }) => {
  await signInBusiness(page);
  await page.goto("/business/products", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "New product" });
  await dialog.getByRole("textbox", { name: /Chocolate Truffle/ }).fill("Cardamom Bun");
  await dialog.getByRole("spinbutton").first().fill("7");
  await dialog.getByRole("button", { name: "Add product" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Cardamom Bun").locator("visible=true").first()).toBeVisible();

  const shopper = await visitor();
  await shopper.goto(`/t/${slug}/order`);
  await expect(shopper.getByText("Cardamom Bun").first()).toBeVisible();
});

test("a partner applies, is approved, and signs in with OTP and then a PIN", async ({ page, db }) => {
  await page.goto("/partner/register", { waitUntil: "networkidle" });
  await page.getByRole("textbox", { name: "Your name" }).fill("Pia Partner");
  await page.getByRole("textbox", { name: "Phone number" }).fill("9812300030");
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: "OTP" }).fill(ACCOUNTS.otp);
  await page.getByRole("button", { name: "Verify & register" }).click();
  await expect(page.getByRole("heading", { name: "Application received" })).toBeVisible();

  const { rows } = await db.query(`SELECT status FROM partner_accounts WHERE name = 'Pia Partner'`);
  expect(rows).toEqual([{ status: "pending_approval" }]);

  /* Approve the application, then sign in for the first time. */
  await db.query(`UPDATE partner_accounts SET status = 'active' WHERE name = 'Pia Partner'`);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await page.getByRole("button", { name: "First time? Sign in with OTP" }).click();
  await page.getByRole("textbox", { name: "Phone number" }).fill("9812300030");
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: "OTP" }).fill(ACCOUNTS.otp);
  await page.getByRole("button", { name: "Verify OTP" }).click();
  await typeCode(page, "Create 4-digit PIN", "5274");
  await typeCode(page, "Confirm PIN", "5274");
  await page.getByRole("button", { name: "Save PIN & sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/partner");
  await page.reload();
  await expect(page).toHaveURL(/\/partner$/);

  /* Sign out, then back in with the PIN. */
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/partner/login");
  await page.getByRole("textbox", { name: "Phone number" }).fill("9812300030");
  await typeCode(page, "4-digit PIN", "5274");
  await page.getByRole("button", { name: "Sign in with PIN" }).click();
  await page.waitForURL((url) => url.pathname === "/partner");
});
