/* The 24 Dec 2026 feedback batch: Reports, the register's customer card and cart lines, the payment source on
   memberships, manager commission, the staff dashboard and the shift label. A crash or a server error on any
   page shows here as a failure (see fixtures.mjs). */
import { hashPassword as hashLoginPin } from "../../lib/auth/password.mjs";
import { ACCOUNTS, expect, signInBusiness, test } from "./fixtures.mjs";

const { slug } = ACCOUNTS.stores.cafe;

/* The dashboard signs requests with "Bearer cookie" and the server wants them to come from its own origin. */
const asDashboard = (page) => ({ Authorization: "Bearer cookie", Origin: new URL(page.url()).origin });

/*
 * The tests below take sales at the register and add team members, which raises notifications for the
 * cafe's owner. The order tests that run after this file count the owner's unread notifications, so
 * what these tests raised is cleared when they finish.
 */
test.afterAll(async () => {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  /* The table is only created once something raises a notification. */
  await client
    .query(`DELETE FROM notifications WHERE "tenantId" = (SELECT id FROM tenants WHERE slug = $1)`, [slug])
    .catch((error) => {
      if (error.code !== "42P01") throw error;
    });
  await client.end();
});

async function cafeId(db) {
  const { rows } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [slug]);
  return rows[0].id;
}

async function addCustomer(db, { id, phone, name, walletBalance = 0 }) {
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, "walletBalance", "createdAt") VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, await cafeId(db), phone, name, walletBalance, new Date().toISOString()],
  );
}

/* A team member who can sign in with a PIN. */
async function addMember(db, { id, phone, name, role, extra = "", values = [] }) {
  await db.query(
    `INSERT INTO users (id, "tenantId", name, phone, role, "loginPinHash", "isActive"${extra ? `, ${extra}` : ""})
     VALUES ($1, $2, $3, $4, $5, $6, true${values.map((_, i) => `, $${i + 7}`).join("")})`,
    [id, await cafeId(db), name, phone, role, hashLoginPin("4821"), ...values],
  );
}

async function openRegister(page) {
  await signInBusiness(page);
  await page.goto("/business/orders?type=all&view=pos", { waitUntil: "networkidle" });
}

async function pickCustomer(page, { phone, name }) {
  await page.getByRole("button", { name: /Add customer/ }).first().click();
  await page.getByPlaceholder(/Search name, phone or email/).fill(phone);
  await page.getByRole("button", { name: new RegExp(name) }).click();
}

/* The cafe's first product, into the bill. */
async function addFirstProduct(page, db) {
  const { rows } = await db.query(`SELECT name FROM products WHERE "tenantId" = $1 ORDER BY name LIMIT 1`, [await cafeId(db)]);
  await page.getByRole("button", { name: new RegExp(rows[0].name, "i") }).first().click();
  const options = page.getByRole("dialog", { name: /^Add / });
  if (await options.isVisible({ timeout: 2000 }).catch(() => false)) {
    await options.getByRole("button", { name: /^Add ₹/ }).click();
  }
}

/* Charge the bill in cash and close the receipt. */
async function chargeInCash(page) {
  await page.getByRole("button", { name: /^Collect ₹/ }).first().click();
  const screen = page.getByRole("dialog", { name: "Collect payment" });
  await screen.getByRole("button", { name: "Cash", exact: true }).click();
  await screen.getByRole("button", { name: /^Charge ₹/ }).click();
  const receipt = page.getByRole("dialog").filter({ hasText: "Payment Received" });
  await expect(receipt).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(receipt).toHaveCount(0);
}

test("the register: add an item as a new line, and a member's wallet is the default way to pay", async ({ page, db }) => {
  await addCustomer(db, { id: "e2e-ft-wallet", phone: "9812300801", name: "Wanda Wallet", walletBalance: 100000 });

  await openRegister(page);
  await pickCustomer(page, { phone: "9812300801", name: "Wanda Wallet" });
  await addFirstProduct(page, db);

  /* One line to start with; "+ Line" adds a separate line of the same item, each with its own note and staff. */
  await expect(page.getByRole("button", { name: "Remove item" })).toHaveCount(1);
  await page.getByRole("button", { name: "Add as a new line" }).first().click();
  await expect(page.getByRole("button", { name: "Remove item" })).toHaveCount(2);

  /* The payment source is not picked: the customer has wallet money and no membership, so the wallet pays. */
  await page.getByRole("button", { name: /^Collect ₹/ }).first().click();
  const screen = page.getByRole("dialog", { name: "Collect payment" });
  await expect(screen).toBeVisible();
  await expect(screen.getByText("Total to pay")).toBeVisible();
  await screen.getByRole("button", { name: /^Charge ₹/ }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Payment Received" })).toBeVisible();

  await expect
    .poll(async () => Number((await db.query(`SELECT "walletBalance" FROM customers WHERE id = 'e2e-ft-wallet'`)).rows[0].walletBalance))
    .toBeLessThan(100000);
});

test("the register: rename the customer and add money to a new customer's wallet", async ({ page, db }) => {
  await addCustomer(db, { id: "e2e-ft-new", phone: "9812300802", name: "Nina Newcomer" });

  await openRegister(page);
  await pickCustomer(page, { phone: "9812300802", name: "Nina Newcomer" });

  await page.getByRole("button", { name: "Edit customer name" }).click();
  const rename = page.getByRole("dialog", { name: "Edit customer name" });
  await rename.getByRole("textbox").fill("Nina Renamed");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(rename).toHaveCount(0);
  await expect(page.getByText("Nina Renamed").first()).toBeVisible();
  expect((await db.query(`SELECT name FROM customers WHERE id = 'e2e-ft-new'`)).rows[0].name).toBe("Nina Renamed");

  /* A customer with an empty wallet can still be topped up from the bill. */
  await page.getByRole("button", { name: "Show details" }).click();
  await page.getByRole("button", { name: "+ Add money" }).click();
  const topup = page.getByRole("dialog", { name: "Add to wallet" });
  await topup.getByPlaceholder("500").fill("250");
  await topup.getByRole("button", { name: "UPI" }).click();
  await topup.getByRole("button", { name: "Add money" }).click();
  await expect(topup).toHaveCount(0);

  await expect
    .poll(async () => Number((await db.query(`SELECT "walletBalance" FROM customers WHERE id = 'e2e-ft-new'`)).rows[0].walletBalance))
    .toBe(250);
});

test("a manager earns a cut of the outlet's paid revenue, and Reports shows the sale", async ({ page, db }) => {
  await addMember(db, {
    id: "e2e-ft-manager",
    phone: "9812300803",
    name: "Mala Manager",
    role: "manager",
    extra: `"managerCommissionRate"`,
    values: [10],
  });

  await openRegister(page);
  await addFirstProduct(page, db);
  await chargeInCash(page);

  await expect
    .poll(async () =>
      Number(
        (
          await db.query(
            `SELECT COALESCE(SUM(amount), 0) AS total FROM staff_commission_entries WHERE "staffId" = 'e2e-ft-manager' AND note = 'outlet revenue'`,
          )
        ).rows[0].total,
      ),
    )
    .toBeGreaterThan(0);

  /* The manager's page shows the outlet's revenue and their cut of it; a manager with no outlet rate would not. */
  await page.goto("/business/team/e2e-ft-manager", { waitUntil: "networkidle" });
  await expect(page.getByText("Outlet revenue", { exact: true })).toBeVisible();
  await expect(page.getByText("Outlet commission", { exact: true })).toBeVisible();
  await expect(page.getByText(/^₹0 · 10%$/)).toHaveCount(0);

  await page.goto("/business/reports", { waitUntil: "networkidle" });
  for (const tab of ["Sales", "Payments", "Staff", "GST"]) await expect(page.getByRole("tab", { name: tab })).toBeVisible();
  for (const preset of ["Today", "Yesterday", "This month", "Last month", "All time"]) {
    await expect(page.getByRole("button", { name: preset })).toBeVisible();
  }

  await page.getByRole("tab", { name: "Payments" }).click();
  await expect(page.getByRole("cell", { name: "Cash" }).first()).toBeVisible();

  await page.getByRole("button", { name: "All time" }).click();
  await page.getByRole("tab", { name: "Staff" }).click();
  await expect(page.getByText("No staff activity in this period")).toHaveCount(0);

  await page.getByRole("button", { name: "Last month" }).click();
  await page.getByRole("tab", { name: "Sales" }).click();
  await expect(page.getByText("No sales in this period")).toBeVisible();

  await page.getByRole("tab", { name: "GST" }).click();
  await expect(page.getByRole("link", { name: "Invoices page" })).toBeVisible();
});

test("the register: Activity and Visit history open in a sheet on the right", async ({ page, db }) => {
  await addCustomer(db, { id: "e2e-ft-visits", phone: "9812300806", name: "Vik Visitor" });
  /* One earlier visit, so the customer card offers the visit history. */
  await db.query(
    `INSERT INTO orders (id, "tenantId", "customerId", status, total, items, payments, "createdAt")
     VALUES ('e2e-ft-visit-1', $1, 'e2e-ft-visits', 'completed', 100, '[]'::jsonb, '[{"method":"cash","amount":100}]'::jsonb, now())`,
    [await cafeId(db)],
  );

  await openRegister(page);
  await pickCustomer(page, { phone: "9812300806", name: "Vik Visitor" });
  await addFirstProduct(page, db);
  await chargeInCash(page);

  /* The bill just charged is a visit of this customer, so both histories have something to show. */
  const onRight = async (sheet) => {
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    const width = page.viewportSize().width;
    expect(box.x + box.width, "flush with the right edge").toBeGreaterThan(width - 2);
    expect(box.x, "not a centred dialog").toBeGreaterThan(width / 3);
  };

  await page.getByRole("button", { name: "Order activity history" }).click();
  const activity = page.getByRole("dialog", { name: "Order activity" });
  await onRight(activity);
  await expect(activity.getByText(/Order created|Appointment created/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(activity).toHaveCount(0);

  await page.getByRole("button", { name: /^Visit history/ }).click();
  const visits = page.getByRole("dialog", { name: "Visit history" });
  await onRight(visits);
  await expect(visits.getByText(/visit/i).first()).toBeVisible();
});

test("Reports: lists are paged and a custom date range can be chosen", async ({ page, db }) => {
  const id = await cafeId(db);

  /* Twelve days of sales, so the by-day list needs a second page. */
  for (let day = 0; day < 12; day += 1) {
    const when = new Date(Date.now() - day * 86400000).toISOString();
    await db.query(
      `INSERT INTO orders (id, "tenantId", status, total, items, payments, "createdAt")
       VALUES ($1, $2, 'completed', 100, '[]'::jsonb, '[{"method":"cash","amount":100}]'::jsonb, $3)`,
      [`e2e-ft-order-${day}`, id, when],
    );
  }

  await signInBusiness(page);
  await page.goto("/business/reports", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "All time" }).click();

  const next = page.getByRole("button", { name: "Next" }).first();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.getByRole("button", { name: "Prev" }).first()).toBeEnabled();

  /* A custom range: pick the two days and the report asks for exactly that window. */
  await page.getByRole("button", { name: "Custom range" }).click();
  const asked = page.waitForResponse((response) => /\/api\/business\/reports.*from=.*to=/.test(response.url()) && response.status() === 200);
  const day = (offset) => new Date(Date.now() - offset * 86400000 + 5.5 * 3600000).toISOString().slice(0, 10);
  await page.getByLabel("From date").fill(day(2));
  await page.getByLabel("To date").fill(day(0));
  await asked;
  await expect(page.getByText("The end date is before the start.")).toHaveCount(0);
});

test("membership: Collect due and Renew ask how it was paid, and a renewal can be more than the plan price", async ({ page, db }) => {
  const id = await cafeId(db);
  const now = new Date().toISOString();
  const month = new Date(Date.now() + 30 * 86400000).toISOString();

  await addCustomer(db, { id: "e2e-ft-member", phone: "9812300804", name: "Maya Member" });
  await db.query(
    `INSERT INTO membership_plans (id, "tenantId", name, price, "durationDays", "discountPercent", "createdAt") VALUES ('e2e-ft-plan', $1, 'Silver Plan', 1000, 30, 5, $2)`,
    [id, now],
  );
  await db.query(
    `INSERT INTO customer_memberships (id, "tenantId", "customerId", "planId", status, "pricePaid", "amountPaid", "discountReceived", "paymentType", "startedAt", "expiresAt", "createdAt")
     VALUES ('e2e-ft-ms', $1, 'e2e-ft-member', 'e2e-ft-plan', 'active', 1000, 400, 0, 'manual', $2, $3, $2)`,
    [id, now, month],
  );

  await signInBusiness(page);
  await page.goto("/business/membership?membershipId=e2e-ft-ms", { waitUntil: "networkidle" });

  /* The details header shows every action as its own button on a wide screen. */
  for (const action of ["Renew", "Collect due", "Cancel membership"]) {
    await expect(page.getByRole("button", { name: action, exact: true })).toBeVisible();
  }

  await page.getByRole("button", { name: "Collect due", exact: true }).click();
  const collect = page.getByRole("dialog", { name: "Collect due" });
  for (const source of ["Cash", "UPI", "Card", "Wallet"]) await expect(collect.getByRole("button", { name: source })).toBeVisible();
  await collect.getByRole("button", { name: "UPI" }).click();
  /* ₹600 is due; ₹900 can be taken, and the ₹300 over stays on the membership as credit. */
  await collect.locator("#collect-due-amount").fill("900");
  await expect(collect.getByText(/₹300 is added as extra credit/)).toBeVisible();
  await collect.getByRole("button", { name: "Record payment" }).click();
  await expect(collect).toHaveCount(0);
  await expect
    .poll(async () => {
      const { rows } = await db.query(`SELECT "amountPaid", "pricePaid" FROM customer_memberships WHERE id = 'e2e-ft-ms'`);
      return `${Number(rows[0].amountPaid)}/${Number(rows[0].pricePaid)}`;
    })
    .toBe("1300/1300");

  await expect
    .poll(async () => (await db.query(`SELECT "paymentType" FROM membership_payments WHERE "membershipId" = 'e2e-ft-ms' AND kind = 'due'`)).rows[0]?.paymentType)
    .toBe("upi");

  await page.getByRole("button", { name: "Renew", exact: true }).click();
  const renew = page.getByRole("dialog", { name: "Renew membership" });
  for (const source of ["Cash", "UPI", "Card"]) await expect(renew.getByRole("button", { name: source })).toBeVisible();
  await renew.getByRole("button", { name: "Card" }).click();
  await renew.getByRole("checkbox", { name: "Paid in full" }).uncheck();
  await renew.locator("#enroll-paid-now").fill("1500");
  await expect(renew.getByText(/extra credit/)).toBeVisible();
  await renew.getByRole("button", { name: "Renew", exact: true }).click();

  /* The ₹1,500 paid is kept whole as the new term's credit, not cut back to the ₹1,000 plan price. */
  await expect
    .poll(async () => {
      const { rows } = await db.query(
        `SELECT "amountPaid", "pricePaid" FROM customer_memberships WHERE "customerId" = 'e2e-ft-member' AND id <> 'e2e-ft-ms'`,
      );
      return rows.length ? `${Number(rows[0].amountPaid)}/${Number(rows[0].pricePaid)}` : "";
    })
    .toBe("1500/1500");
  expect(
    (await db.query(`SELECT "paymentType" FROM membership_payments WHERE kind = 'enrol' AND "membershipId" <> 'e2e-ft-ms' AND "tenantId" = $1`, [id])).rows.map((r) => r.paymentType),
  ).toContain("card");
});

test("staff see their own day, not the business's money, and cannot open Reports", async ({ page, db }) => {
  await addMember(db, { id: "e2e-ft-staff", phone: "9812300805", name: "Sam Staff", role: "staff" });

  await signInBusiness(page, { phone: "9812300805", pin: "4821" });
  await expect(page.getByText("My day")).toBeVisible();
  /* Without a shift of their own they work the store's hours - the card says so rather than "No shift today". */
  await expect(page.getByText(/Store hours|Store closed|No shift set/)).toBeVisible();
  await expect(page.getByText("No shift today")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Reports" })).toHaveCount(0);

  /* Nor the business's sharing and catalogue shortcuts. */
  for (const name of ["Share QR", "Google reviews", /^Add /, /^New /]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
  await expect(page.getByText("Everything is up to date")).toHaveCount(0);

  /* No business-wide attention list or recent records on a staff dashboard. */
  await expect(page.getByText("Needs Your Attention")).toHaveCount(0);
  await expect(page.getByText(/^Recent (Orders|Appointments|Bookings)/)).toHaveCount(0);

  /* Check in is a tile that is also the button; once done the time shows under it, and Check out opens. */
  const checkIn = page.getByRole("button", { name: /^Check in$/ });
  const checkOut = page.getByRole("button", { name: /^Check out$/ });
  await expect(checkOut).toBeDisabled();
  await checkIn.click();
  const checkedIn = page.getByRole("button", { name: /^Checked in\s*\d{1,2}:\d{2}/ });
  await expect(checkedIn).toBeVisible();
  await expect(checkedIn).toBeDisabled();
  await expect(checkOut).toBeEnabled();
  await checkOut.click();
  await expect(page.getByRole("button", { name: /^Checked out\s*\d{1,2}:\d{2}/ })).toBeVisible();

  /* For staff the menu item is "My earnings" and the page opens on that tab, with Attendance next. */
  await expect(page.getByRole("link", { name: "My earnings" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Attendance", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "My earnings" }).first().click();
  await expect(page.getByRole("tab", { name: "My earnings" }).or(page.getByRole("button", { name: "My earnings" })).first()).toBeVisible();
  await expect(page.getByText("Total earned")).toBeVisible();
  await page.getByRole("tab", { name: "Attendance" }).or(page.getByRole("button", { name: "Attendance" })).first().click();

  /* The same tiles are on the Team page. */
  await expect(page.getByRole("button", { name: /^Checked in\s*\d{1,2}:\d{2}/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Checked out\s*\d{1,2}:\d{2}/ })).toBeVisible();
  await page.goto("/business", { waitUntil: "networkidle" });

  /* Their own earnings show without any page permission; customers and the catalogue do not. */
  await expect(page.getByText(/My earnings:/)).toBeVisible();
  await expect(page.getByText("Customers", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Catalogue|Top products|Top services/i)).toHaveCount(0);
  const mine = await page.request.get("/api/business/me/commission", { headers: asDashboard(page) });
  expect(mine.ok(), await mine.text()).toBe(true);

  const dashboard = await page.request.get("/api/business/dashboard", { headers: asDashboard(page) });
  expect(dashboard.ok(), await dashboard.text()).toBe(true);
  const { stats, overview } = await dashboard.json();
  expect(Object.values(stats.revenue).every((value) => value === 0)).toBe(true);
  expect(overview.unpaidAmount).toBe(0);
  expect(stats.products).toBe(0);
  expect(overview.totalCustomers).toBe(0);

  const reports = await page.request.get("/api/business/reports?type=sales", { headers: asDashboard(page) });
  expect(reports.status()).toBe(403);

  await page.goto("/business/reports");
  await expect(page).not.toHaveURL(/\/business\/reports$/);
});

test("team: a staff member's role can be changed to manager", async ({ page, db }) => {
  await addMember(db, { id: "e2e-ft-promote", phone: "9812300807", name: "Pia Promote", role: "staff" });

  await signInBusiness(page);
  await page.goto("/business/team", { waitUntil: "networkidle" });
  await page.getByText("Pia Promote").locator("visible=true").first().click();
  await page.getByRole("button", { name: /^Edit/ }).first().click();

  const edit = page.getByRole("dialog", { name: "Edit team member" });
  await expect(edit).toBeVisible();
  await page.waitForTimeout(400); /* the dialog notes how the form opened before it counts changes */
  await edit.getByRole("combobox", { name: "Role" }).selectOption("manager");
  await expect(edit.getByText("Outlet revenue commission (%)")).toBeVisible();
  await edit.getByRole("button", { name: "Save changes" }).click();

  await page.getByRole("button", { name: "Change role" }).click();
  await expect(page.getByText("Member updated")).toBeVisible();

  const { rows } = await db.query(`SELECT role FROM users WHERE id = 'e2e-ft-promote'`);
  expect(rows[0].role).toBe("manager");
});

test("a member promoted to manager can use manager APIs without signing in again", async ({ page, db }) => {
  await addMember(db, { id: "e2e-ft-lift", phone: "9812300808", name: "Lee Lifted", role: "staff" });

  await signInBusiness(page, { phone: "9812300808", pin: "4821" });
  const before = await page.request.get("/api/business/reports?type=sales", { headers: asDashboard(page) });
  expect(before.status()).toBe(403);

  await db.query(`UPDATE users SET role = 'manager' WHERE id = 'e2e-ft-lift'`);

  const after = await page.request.get("/api/business/reports?type=sales", { headers: asDashboard(page) });
  expect(after.status()).toBe(200);
  const devices = await page.request.get("/api/business/team/biometric/devices", { headers: asDashboard(page) });
  expect(devices.status(), "not refused for the role (a feature that is off answers 403 too)").not.toBe(401);
});

test("wallet page: + Wallet in the header picks a customer and tops up their wallet", async ({ page, db }) => {
  await addCustomer(db, { id: "e2e-ft-topup", phone: "9812300809", name: "Tara Topup" });

  await signInBusiness(page);
  await page.goto("/business/wallet", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Wallet", exact: true }).first().click();
  const picker = page.getByRole("dialog").filter({ hasText: "Choose the customer to top up" });
  await picker.getByRole("searchbox", { name: "Search customers" }).fill("Tara");
  await picker.getByRole("button", { name: /Tara Topup/ }).click();

  const dialog = page.getByRole("dialog").filter({ hasText: "Tara Topup" }).last();
  await dialog.getByLabel("Amount (₹)").fill("500");
  await dialog.getByRole("combobox", { name: "Reason" }).selectOption("Cash top-up at counter");
  await dialog.getByRole("button", { name: "Review" }).click();
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Customer updated")).toBeVisible();

  const { rows } = await db.query(`SELECT "walletBalance" AS b FROM customers WHERE id = 'e2e-ft-topup'`);
  expect(Number(rows[0].b)).toBe(500);
});
