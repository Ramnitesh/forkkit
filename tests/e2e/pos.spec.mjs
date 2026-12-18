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

/* A member with a short credit buying the cafe's first product, up to the payment screen. */
async function startBill(page, db, { phone, name }) {
  await signInBusiness(page);
  await page.goto("/business/orders?type=all&view=pos", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Add customer/ }).first().click();
  await page.getByPlaceholder(/Search name, phone or email/).fill(phone);
  await page.getByRole("button", { name: new RegExp(name) }).click();

  const { rows: [product] } = await db.query(
    `SELECT p.name FROM products p JOIN tenants t ON t.id = p."tenantId" WHERE t.slug = $1 ORDER BY p.name LIMIT 1`,
    [slug],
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
  return screen;
}

test("a shared membership cannot be overdrawn: only Cash, UPI and Card cover the rest", async ({ page, db }) => {
  const { rows: [cafe] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [slug]);
  const now = new Date().toISOString();
  const month = new Date(Date.now() + 30 * 86400000).toISOString();

  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, "createdAt") VALUES ('e2e-sh-customer', $1, '9812300778', 'Sana Shared', $2)`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO membership_plans (id, "tenantId", name, price, "durationDays", "discountPercent", "createdAt") VALUES ('e2e-sh-plan', $1, 'Family Plan', 5, 30, 2, $2)`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO membership_groups (id, "tenantId", name, "planId", "isShared", "createdAt") VALUES ('e2e-sh-group', $1, 'Sana Family', 'e2e-sh-plan', true, $2)`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO customer_memberships (id, "tenantId", "customerId", "planId", "groupId", "sharedRunId", status, "pricePaid", "amountPaid", "discountReceived", "paymentType", "startedAt", "expiresAt", "createdAt")
     VALUES ('e2e-sh-membership', $1, 'e2e-sh-customer', 'e2e-sh-plan', 'e2e-sh-group', 'e2e-sh-run', 'active', 5, 5, 0, 'manual', $2, $3, $2)`,
    [cafe.id, now, month],
  );

  const screen = await startBill(page, db, { phone: "9812300778", name: "Sana Shared" });

  /* The membership pays what it has and the rest is collected another way - there is no overdraft card. */
  await expect(screen.getByText(/Collect the other/)).toBeVisible();
  for (const method of ["Cash", "UPI", "Card"]) {
    await expect(screen.getByRole("button", { name: new RegExp(`^${method}`) }).last()).toBeVisible();
  }
  await expect(screen.getByRole("button", { name: /^Overdrawn/ })).toHaveCount(0);
});

test("renewing a plan takes an earlier overdraft off the new credit", async ({ page, db }) => {
  const { rows: [cafe] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [slug]);
  const now = new Date().toISOString();
  const month = new Date(Date.now() + 30 * 86400000).toISOString();

  /* ₹1,000 paid in, ₹1,100 drawn: ₹100 overdrawn. */
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, "createdAt") VALUES ('e2e-rn-customer', $1, '9812300779', 'Rina Renewal', $2)`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO membership_plans (id, "tenantId", name, price, "durationDays", "discountPercent", "createdAt") VALUES ('e2e-rn-plan', $1, 'Gold Plan', 1000, 30, 5, $2)`,
    [cafe.id, now],
  );
  await db.query(
    `INSERT INTO customer_memberships (id, "tenantId", "customerId", "planId", status, "pricePaid", "amountPaid", "discountReceived", "paymentType", "startedAt", "expiresAt", "createdAt")
     VALUES ('e2e-rn-old', $1, 'e2e-rn-customer', 'e2e-rn-plan', 'active', 1000, 1000, 1100, 'manual', $2, $3, $2)`,
    [cafe.id, now, month],
  );

  await signInBusiness(page);
  /* The dashboard signs requests with "Bearer cookie" and the server wants them to come from its own origin. */
  const response = await page.request.post("/api/business/membership", {
    headers: { Authorization: "Bearer cookie", Origin: new URL(page.url()).origin },
    data: { action: "enroll", planId: "e2e-rn-plan", customerId: "e2e-rn-customer" },
  });
  expect(response.ok(), await response.text()).toBe(true);

  const { rows } = await db.query(
    `SELECT id, "amountPaid", "discountReceived" FROM customer_memberships WHERE "customerId" = 'e2e-rn-customer' ORDER BY "createdAt"`,
  );
  const old = rows.find((row) => row.id === "e2e-rn-old");
  const renewed = rows.find((row) => row.id !== "e2e-rn-old");

  expect(rows).toHaveLength(2);
  /* The old run is settled back to a zero balance; the new one starts ₹100 used, so ₹900 of ₹1,000 is left. */
  expect(Number(old.discountReceived)).toBe(1000);
  expect(Number(renewed.amountPaid)).toBe(1000);
  expect(Number(renewed.discountReceived)).toBe(100);
});
