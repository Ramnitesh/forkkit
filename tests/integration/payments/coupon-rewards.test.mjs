/*
 * When a coupon pays the referrer, and when a cancellation takes the friend's
 * bonus back. Runs against a disposable database. See database.test.mjs for how
 * to run.
 */
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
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
const { runStatusEffects } = await import("../../../lib/orders/update/status-effects.js");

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

const one = async (sql, params) => (await db.query(sql, params)).rows[0];
let phones = 9600000000 + randomInt(1000000);

/* A store running a coupon program, with a friend who used a referrer's code. */
async function referral(program) {
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(
    `INSERT INTO tenants (id, slug, name, template, "whatsappNumber")
     VALUES ($1, $1, 'Store', 'restaurant', '+919800000000')`,
    [tenantId],
  );
  for (const featureKey of ["customers", "customerWallet", "coupons"]) {
    const granted = await grantFeature({ tenantId, featureKey, isComp: true, adminNote: "test" });
    assert.equal(granted.ok, true, `${featureKey}: ${granted.error}`);
  }

  const person = async () => {
    const id = `customer-${randomUUID()}`;
    await db.query(
      `INSERT INTO customers (id, "tenantId", phone, name, "createdAt") VALUES ($1, $2, $3, 'Asha', $4)`,
      [id, tenantId, `+91${(phones += 1)}`, new Date().toISOString()],
    );
    return id;
  };
  const referrer = await person();
  const friend = await person();

  await coupons.saveProgram(tenantId, program);
  const { code } = await coupons.getOrCreateCouponCode(tenantId, referrer);
  const bound = await coupons.bindCoupon({ tenantId, code, redeemerCustomerId: friend });
  assert.equal(bound.ok, true, bound.error);

  return { tenantId, referrer, friend };
}

/* The friend's unpaid pickup order. */
async function order(store) {
  const id = `order-${randomUUID()}`;
  await db.query(
    `INSERT INTO orders (id, "tenantId", "customerId", items, subtotal, total, status, mode, "paymentStatus", "createdAt")
     VALUES ($1, $2, $3, '[]'::jsonb, 200, 200, 'pending', 'pickup', 'unpaid', $4)`,
    [id, store.tenantId, store.friend, new Date().toISOString()],
  );
  return id;
}

async function setStatus(store, orderId, status) {
  const previous = await one(`SELECT * FROM orders WHERE id = $1`, [orderId]);
  await db.query(`UPDATE orders SET status = $2 WHERE id = $1`, [orderId, status]);
  await runStatusEffects({
    db,
    user: { tenantId: store.tenantId, userId: "staff" },
    body: { status },
    orderId,
    before: previous,
    hardResetRequested: false,
    draft: { events: [] },
  });
}

const wallet = async (customerId) =>
  Number((await one(`SELECT "walletBalance" FROM customers WHERE id = $1`, [customerId])).walletBalance);

test("completing an unpaid counter order pays the referrer", async () => {
  const store = await referral({ sharerRewardAmount: 100, redeemerRewardAmount: 50, requirePaid: true });

  await setStatus(store, await order(store), "completed");

  assert.equal(await wallet(store.referrer), 100);
  assert.equal(await wallet(store.friend), 50);
});

test("a bonus earned with no referrer reward survives a later cancellation", async () => {
  const store = await referral({ sharerRewardAmount: 0, redeemerRewardAmount: 50, requirePaid: true });

  await setStatus(store, await order(store), "completed");
  await setStatus(store, await order(store), "cancelled");

  assert.equal(await wallet(store.friend), 50);
});

test("cancelling before anything qualified still takes the bonus back", async () => {
  const store = await referral({ sharerRewardAmount: 0, redeemerRewardAmount: 50, requirePaid: true });

  await setStatus(store, await order(store), "cancelled");

  assert.equal(await wallet(store.friend), 0);
});

/* A completed order the friend's wallet covered in full. */
async function walletOrder(amount, { redeemerRewardAmount = 50 } = {}) {
  const store = await referral({ sharerRewardAmount: 100, redeemerRewardAmount, requirePaid: true });
  const id = await order(store);
  await db.query(`UPDATE orders SET total = $2, "walletApplied" = $2 WHERE id = $1`, [id, amount]);
  await setStatus(store, id, "completed");

  return store;
}

test("an order covered by wallet money beyond the bonus pays the referrer", async () => {
  const store = await walletOrder(200);

  assert.equal(await wallet(store.referrer), 100);
});

test("an order the bonus alone could cover does not pay the referrer", async () => {
  const store = await walletOrder(50);

  assert.equal(await wallet(store.referrer), 0);
});

