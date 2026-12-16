/*
 * Coupons, inventory and partner payouts against a disposable database, mostly
 * "two requests at once". See database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const { grantFeature } = await import("../../../lib/growth/features.js");
const coupons = await import("../../../lib/growth/coupons.js");
const inventory = await import("../../../lib/orders/inventory.js");
const payouts = await import("../../../lib/partner/partner-payouts.js");
const { cleanupDuplicateEnrollments } = await import("../../../lib/growth/membership.js");

let db;

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../../migrations", import.meta.url)));
  } finally {
    client.release();
  }
});

after(() => db?.end());

const now = () => new Date().toISOString();
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
/* Opens the pool's connections first, so the calls really do overlap. */
const times = async (n, action) => {
  await Promise.all(Array.from({ length: 10 }, () => db.query("SELECT pg_sleep(0.02)")));
  return Promise.all(Array.from({ length: n }, action));
};
/* Holds the item's row locked until every call has read what it reads, so all
   of them reach their write together instead of depending on timing. */
async function togetherOn(itemId, n, action) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM inventory_items WHERE id = $1 FOR UPDATE", [itemId]);
    const calls = times(n, action);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await client.query("COMMIT");
    return await calls;
  } finally {
    client.release();
  }
}


async function store(...features) {
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(`INSERT INTO tenants (id, slug, name) VALUES ($1, $1, 'Store')`, [tenantId]);
  for (const featureKey of features) {
    const granted = await grantFeature({ tenantId, featureKey, isComp: true, adminNote: "test" });
    assert.equal(granted.ok, true, `${featureKey}: ${granted.error}`);
  }
  return tenantId;
}

async function customer(tenantId, phone) {
  const id = `customer-${randomUUID()}`;
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "createdAt") VALUES ($1, $2, $3, $4)`,
    [id, tenantId, phone, now()],
  );
  return id;
}

const balanceOf = async (customerId) =>
  Number((await one(`SELECT "walletBalance" AS b FROM customers WHERE id = $1`, [customerId])).b);

/* ---------- coupons ---------- */

async function couponSetup() {
  const tenantId = await store("customers", "customerWallet", "coupons");
  await coupons.saveProgram(tenantId, {
    isActive: true,
    sharerRewardAmount: 50,
    redeemerRewardAmount: 20,
    minOrderValue: 0,
  });
  const sharer = await customer(tenantId, "+919800000010");
  const redeemer = await customer(tenantId, "+919800000020");
  const code = await coupons.getOrCreateCouponCode(tenantId, sharer);
  const bind = () =>
    coupons.bindCoupon({ tenantId, code: code.code ?? code, redeemerCustomerId: redeemer });
  return { tenantId, sharer, redeemer, bind };
}

async function completedOrder(tenantId, customerId) {
  const id = `order-${randomUUID()}`;
  await db.query(
    `INSERT INTO orders (id, "tenantId", "customerId", mode, status, total, "paymentStatus", "paymentAmount", "createdAt")
     VALUES ($1, $2, $3, 'delivery', 'completed', 1000, 'paid', 1000, $4)`,
    [id, tenantId, customerId, now()],
  );
  return id;
}

test("binding a code twice at once credits the bonus once", async () => {
  const { redeemer, bind } = await couponSetup();
  const results = await times(5, bind);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal(await balanceOf(redeemer), 20);
});

test("completing the qualifying order twice pays the sharer once", async () => {
  const { tenantId, sharer, redeemer, bind } = await couponSetup();
  await bind();
  const orderId = await completedOrder(tenantId, redeemer);
  await times(5, () => coupons.processCouponRewardForOrder(tenantId, orderId));
  await coupons.processCouponRewardForOrder(tenantId, orderId);
  assert.equal(await balanceOf(sharer), 50);
});

test("cancelling twice at once takes the bonus back once", async () => {
  const { tenantId, redeemer, bind } = await couponSetup();
  await bind();
  await times(5, () => coupons.clawbackRedeemerBonus({ tenantId, customerId: redeemer }));
  assert.equal(await balanceOf(redeemer), 0);
});

test("a bonus that could not be saved can be claimed again", async () => {
  const { tenantId, redeemer, bind } = await couponSetup();
  await db.query(`ALTER TABLE wallet_transactions ADD CONSTRAINT test_reject CHECK ("tenantId" <> '${tenantId}') NOT VALID`);
  try {
    await assert.rejects(bind(), /test_reject/);
  } finally {
    await db.query(`ALTER TABLE wallet_transactions DROP CONSTRAINT test_reject`);
  }
  assert.equal(await balanceOf(redeemer), 0);
  /* Nothing was left behind, so the customer can simply try again. */
  assert.equal((await bind()).ok, true);
  assert.equal(await balanceOf(redeemer), 20);
});

/* ---------- inventory ---------- */

async function stockItem(stock) {
  const tenantId = await store("inventory");
  const productId = `product-${randomUUID()}`;
  const itemId = `item-${randomUUID()}`;
  await db.query(`INSERT INTO products (id, "tenantId", name) VALUES ($1, $2, 'P')`, [productId, tenantId]);
  await db.query(
    `INSERT INTO inventory_items (id, "tenantId", "productId", name, "stockQty", "isActive", "createdAt")
     VALUES ($1, $2, $3, 'Item', $4, true, $5)`,
    [itemId, tenantId, productId, stock, now()],
  );
  const stockNow = async () =>
    Number((await one(`SELECT "stockQty" AS q FROM inventory_items WHERE id = $1`, [itemId])).q);
  const movements = async () =>
    Number((await one(`SELECT COALESCE(SUM(qty), 0) AS q FROM stock_movements WHERE "itemId" = $1`, [itemId])).q);
  return { tenantId, productId, itemId, stockNow, movements };
}

test("completing an order deducts stock, cancelling restores it", async () => {
  const { tenantId, productId, stockNow } = await stockItem(10);
  const orderId = `order-${randomUUID()}`;
  await inventory.deductStockForOrder(tenantId, orderId, [{ productId, qty: 3 }]);
  assert.equal(await stockNow(), 7);
  await inventory.restoreStockForOrder(tenantId, orderId);
  await inventory.restoreStockForOrder(tenantId, orderId);
  assert.equal(await stockNow(), 10);
});

test("an order completed again after cancelling deducts stock again", async () => {
  const { tenantId, productId, stockNow } = await stockItem(10);
  const orderId = `order-${randomUUID()}`;
  const items = [{ productId, qty: 3 }];
  await inventory.deductStockForOrder(tenantId, orderId, items);
  await inventory.restoreStockForOrder(tenantId, orderId);
  await inventory.deductStockForOrder(tenantId, orderId, items);
  assert.equal(await stockNow(), 7);
});

test("completing one order twice at once deducts stock once", async () => {
  const { tenantId, productId, itemId, stockNow } = await stockItem(10);
  const orderId = `order-${randomUUID()}`;
  await togetherOn(itemId, 5, () => inventory.deductStockForOrder(tenantId, orderId, [{ productId, qty: 2 }]));
  assert.equal(await stockNow(), 8);
});

test("stock movements add up to the stock when sales overlap", async () => {
  const { tenantId, itemId, stockNow, movements } = await stockItem(5);
  await togetherOn(itemId, 5, () => inventory.applyStockMovement({ tenantId, itemId, type: "sale", qty: -5 }));
  assert.equal(await stockNow(), 0);
  assert.equal(await movements(), -5);
});

test("tracked product stock is deducted and restored once", async () => {
  const tenantId = await store();
  const productId = `product-${randomUUID()}`;
  const orderId = `order-${randomUUID()}`;
  await db.query(`INSERT INTO products (id, "tenantId", name, "stockQty") VALUES ($1, $2, 'P', 10)`, [productId, tenantId]);
  await db.query(
    `INSERT INTO orders (id, "tenantId", status, items, "createdAt") VALUES ($1, $2, 'completed', $3::jsonb, $4)`,
    [orderId, tenantId, JSON.stringify([{ productId, qty: 4 }]), now()],
  );
  const stockNow = async () => Number((await one(`SELECT "stockQty" AS q FROM products WHERE id = $1`, [productId])).q);

  await times(5, () => inventory.deductProductStockForOrder(tenantId, orderId));
  assert.equal(await stockNow(), 6);
  await db.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [orderId]);
  await times(5, () => inventory.restoreProductStockForOrder(tenantId, orderId));
  assert.equal(await stockNow(), 10);
});

/* ---------- partner payouts ---------- */

async function partnerWithCommission() {
  const accountId = `partner-${randomUUID()}`;
  const commissionId = `commission-${randomUUID()}`;
  await db.query(
    `INSERT INTO partner_accounts (id, phone, name, "referralCode", status, "createdAt", "updatedAt")
     VALUES ($1, $1, 'Partner', $1, 'active', $2, $2)`,
    [accountId, now()],
  );
  await db.query(
    `INSERT INTO commissions (id, "tenantId", "accountId", type, "sourceType", "sourceRequestId", amount, status, "createdAt")
     VALUES ($1, 'none', $2, 'direct', 'subscription', $1, 10000, 'qualified', $3)`,
    [commissionId, accountId, now()],
  );
  const commission = () => one(`SELECT status, "payoutId" FROM commissions WHERE id = $1`, [commissionId]);
  const batch = () => payouts.createPayoutBatch({ accountIds: [accountId] });
  return { accountId, commission, batch };
}

test("two payout batches at once create one payout", async () => {
  const { accountId, batch } = await partnerWithCommission();
  await times(5, batch);
  const row = await one(`SELECT count(*) AS n, sum(amount) AS total FROM payouts WHERE "accountId" = $1`, [accountId]);
  assert.equal(Number(row.n), 1);
  assert.equal(Number(row.total), 10000);
});

test("a payout is marked paid once and cannot then be rejected", async () => {
  const { commission, batch } = await partnerWithCommission();
  const [payout] = (await batch()).payouts;
  const results = await times(5, () => payouts.markPayoutPaid(payout.id, { reference: "UTR1" }));
  assert.equal(results.filter((r) => r.ok && !r.alreadyPaid).length, 1);
  assert.equal((await payouts.rejectPayout(payout.id)).ok, false);
  assert.equal((await commission()).status, "paid");
});

test("rejecting a payout returns its commission for a later batch", async () => {
  const { commission, batch } = await partnerWithCommission();
  const [payout] = (await batch()).payouts;
  assert.equal((await payouts.rejectPayout(payout.id, "wrong account")).ok, true);
  assert.deepEqual(await commission(), { status: "qualified", payoutId: null });
  assert.equal((await batch()).payouts.length, 1);
});

test("a duplicate enrolment is refunded once, however many clean-ups overlap", async () => {
  const tenantId = randomUUID();
  const customerId = randomUUID();
  const planId = randomUUID();
  await db.query(
    `INSERT INTO tenants (id, slug, name, "whatsappNumber") VALUES ($1, $1, 'Store', '+919800000000')`,
    [tenantId],
  );
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, "walletBalance", "createdAt") VALUES ($1, $2, '+919811111111', 'Asha', 0, $3)`,
    [customerId, tenantId, now()],
  );
  await db.query(
    `INSERT INTO membership_plans (id, "tenantId", name, price, "walletCredit", "createdAt") VALUES ($1, $2, 'Gold', 100, 0, $3)`,
    [planId, tenantId, now()],
  );
  const bought = now();
  for (const id of [randomUUID(), randomUUID()]) {
    await db.query(
      `INSERT INTO customer_memberships (id, "tenantId", "customerId", "planId", status, "startedAt", "pricePaid", "amountPaid", "paymentType", "createdAt")
       VALUES ($1, $2, $3, $4, 'active', $5, 100, 100, 'wallet', $5)`,
      [id, tenantId, customerId, planId, bought],
    );
  }

  const removed = await times(5, () => cleanupDuplicateEnrollments(tenantId));

  assert.deepEqual(removed.sort(), [0, 0, 0, 0, 1]);
  assert.equal(Number((await one(`SELECT "walletBalance" FROM customers WHERE id = $1`, [customerId])).walletBalance), 100);
});

