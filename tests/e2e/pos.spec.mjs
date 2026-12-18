/* The register: a bill can be opened for payment, charged and its payment read back.
   A crash in the cart or the payment screen shows here as a page error (see fixtures.mjs). */
import { ACCOUNTS, expect, signInBusiness, test } from "./fixtures.mjs";

const { slug } = ACCOUNTS.stores.cafe;

test("the payment screen opens, takes a cash payment and shows it afterwards", async ({ page, db }) => {
  const { rows } = await db.query(
    `SELECT p.name FROM products p JOIN tenants t ON t.id = p."tenantId" WHERE t.slug = $1 ORDER BY p.name LIMIT 1`,
    [slug],
  );
  expect(rows.length, "the cafe has a product to sell").toBe(1);

  await signInBusiness(page);
  await page.goto("/business/orders?type=all&view=pos", { waitUntil: "networkidle" });
  await expect(page.getByText(/Something went wrong/i)).toHaveCount(0);

  await page.getByRole("button", { name: new RegExp(rows[0].name, "i") }).first().click();
  /* A product with add-ons asks first; a plain one goes straight into the bill. */
  const options = page.getByRole("dialog", { name: /^Add / });
  if (await options.isVisible({ timeout: 2000 }).catch(() => false)) {
    await options.getByRole("button", { name: /^Add ₹/ }).click();
  }
  await page.getByRole("button", { name: /^Collect ₹/ }).first().click();

  const screen = page.getByRole("dialog", { name: "Collect payment" });
  await expect(screen).toBeVisible();
  await expect(screen.getByText("Total to pay")).toBeVisible();

  await screen.getByRole("button", { name: "Cash", exact: true }).click();
  await screen.getByRole("button", { name: /^Charge ₹/ }).click();

  /* The receipt dialog follows a charge; the payment screen has closed behind it. */
  const receipt = page.getByRole("dialog").filter({ hasText: "Payment Received" });
  await expect(receipt).toBeVisible();
  await expect(screen).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(receipt).toHaveCount(0);

  const charged = page.getByRole("button", { name: /^Payment charged ₹/ });
  await expect(charged).toBeVisible();
  await charged.click();

  const paid = page.getByRole("dialog", { name: "Payment" });
  await expect(paid.getByText("Payment history")).toBeVisible();
  await expect(paid.getByText("Total", { exact: true })).toBeVisible();
  await paid.getByRole("button", { name: "Close" }).last().click();
  await expect(paid).toHaveCount(0);
});

test("a bill larger than the membership credit can be put on the membership as an overdraft", async ({ page, db }) => {
  const { rows: [cafe] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [slug]);
  const now = new Date().toISOString();
  const month = new Date(Date.now() + 30 * 86400000).toISOString();

  /* A member with ₹5 of credit on a plan that covers everything, who will buy a ₹9 item. */
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, "createdAt") VALUES ('e2e-od-customer', $1, '9812300777', 'Olive Overdraw', $2)`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO membership_plans (id, "tenantId", name, price, "durationDays", "discountPercent", "createdAt") VALUES ('e2e-od-plan', $1, 'Tiny Plan', 5, 30, 2, $2)`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO customer_memberships (id, "tenantId", "customerId", "planId", status, "pricePaid", "amountPaid", "discountReceived", "paymentType", "startedAt", "expiresAt", "createdAt")
     VALUES ('e2e-od-membership', $1, 'e2e-od-customer', 'e2e-od-plan', 'active', 5, 5, 0, 'manual', $2, $3, $2)`,
    [cafe.id, now, month],
  );

  await signInBusiness(page);
  await page.goto("/business/orders?type=all&view=pos", { waitUntil: "networkidle" });

  await page.getByRole("button", { name: /Add customer/ }).first().click();
  await page.getByPlaceholder(/Search name, phone or email/).fill("9812300777");
  await page.getByRole("button", { name: /Olive Overdraw/ }).click();

  const { rows: [product] } = await db.query(
    `SELECT p.name FROM products p WHERE p."tenantId" = $1 ORDER BY p.name LIMIT 1`,
    [cafe.id],
  );
  await page.getByRole("button", { name: new RegExp(product.name, "i") }).first().click();
  const options = page.getByRole("dialog", { name: /^Add / });
  if (await options.isVisible({ timeout: 2000 }).catch(() => false)) {
    await options.getByRole("button", { name: /^Add ₹/ }).click();
  }
  await page.getByRole("button", { name: /^Collect ₹/ }).first().click();

  const screen = page.getByRole("dialog", { name: "Collect payment" });
  await expect(screen).toBeVisible();
  await screen.getByRole("button", { name: /^Membership/ }).click();

  /* The credit is short, so the overdraft sits beside Cash, UPI and Card. */
  const overdraft = screen.getByRole("button", { name: /^Overdrawn/ });
  await expect(overdraft).toBeVisible();
  await overdraft.click();
  await expect(overdraft).toHaveAttribute("aria-pressed", "true");
  await expect(screen.getByText("Membership overdrawn")).toBeVisible();

  await screen.getByRole("button", { name: /^Charge ₹/ }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Payment Received" })).toBeVisible();

  /* More was drawn than was ever paid in: nothing negative is stored, the excess shows as overdrawn. */
  await expect
    .poll(async () => {
      const { rows } = await db.query(
        `SELECT "amountPaid", "discountReceived" FROM customer_memberships WHERE id = 'e2e-od-membership'`,
      );
      return Number(rows[0].discountReceived) > Number(rows[0].amountPaid);
    })
    .toBe(true);
  const { rows: [after] } = await db.query(
    `SELECT "amountPaid", "discountReceived" FROM customer_memberships WHERE id = 'e2e-od-membership'`,
  );
  expect(Number(after.amountPaid)).toBe(5);
});
