/*
 * Paying for features online switches them on without an admin. Cashfree is
 * faked: what it says about an order is the only input that matters here.
 * Runs against a disposable database; see database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;
process.env.CASHFREE_CLIENT_ID = "test-client";
process.env.CASHFREE_CLIENT_SECRET = "cfsk_test_secret";
process.env.CASHFREE_ENVIRONMENT = "sandbox";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { purchaseFeaturesWithCashfree, cashfreeCustomerId } = await import(
  "../../../lib/growth/feature-online-payment.js"
);
const { getActiveFeatures } = await import("../../../lib/growth/features.js");

const tenantId = `tenant-${randomUUID()}`;
const otherTenantId = `tenant-${randomUUID()}`;
let db;

/* orderId -> what Cashfree would answer for it. */
const cashfreeOrders = new Map();
const realFetch = globalThis.fetch;

before(async () => {
  await ensureSchema();
  db = getDb();
  for (const id of [tenantId, otherTenantId]) {
    await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Store', 'active')`, [id]);
  }
  globalThis.fetch = async (input, init) => {
    const match = String(input).match(/sandbox\.cashfree\.com\/pg\/orders\/(.+)$/);
    if (!match) return realFetch(input, init);
    const order = cashfreeOrders.get(decodeURIComponent(match[1]));
    return new Response(JSON.stringify(order || { message: "order not found" }), { status: order ? 200 : 404 });
  };
});

after(async () => {
  globalThis.fetch = realFetch;
  await db?.end();
});

function order({ status = "PAID", amount = 499, tenant = tenantId } = {}) {
  const id = `order_${randomUUID()}`;
  cashfreeOrders.set(id, {
    order_status: status,
    order_amount: amount,
    customer_details: { customer_id: cashfreeCustomerId(tenant) },
  });
  return id;
}

const buy = (cashfreeOrderId, featureKeys = ["seo"]) =>
  purchaseFeaturesWithCashfree({ tenantId, featureKeys, cashfreeOrderId });

test("a paid order switches the feature on, approved by the system", async () => {
  const result = await buy(order());

  assert.equal(result.ok, true);
  assert.equal(result.approved, true);
  assert.equal(result.request.status, "approved");
  assert.ok((await getActiveFeatures(tenantId)).includes("seo"));

  const { rows } = await db.query(
    `SELECT "actorName" FROM platform_audit_log WHERE "targetId" = $1 AND action = 'feature.payment.approved'`,
    [tenantId],
  );
  assert.equal(rows[0]?.actorName, "System (Cashfree)");
});

test("one payment cannot be used twice", async () => {
  const id = order({ amount: 599 });

  assert.equal((await buy(id, ["teams"])).approved, true);

  const again = await buy(id, ["teams"]);
  assert.equal(again.ok, false);
  assert.match(again.error, /already been submitted/);
});

test("another business's payment is refused and nothing is created", async () => {
  const id = order({ tenant: otherTenantId });
  const result = await buy(id, ["inventory"]);

  assert.equal(result.ok, false);
  assert.equal(result.status, 403);
  const { rowCount } = await db.query(`SELECT 1 FROM feature_payment_requests WHERE "tenantId" = $1 AND "featureKeys" ? 'inventory'`, [tenantId]);
  assert.equal(rowCount, 0);
});

test("an unpaid or unknown order is refused", async () => {
  const unpaid = await buy(order({ status: "ACTIVE" }), ["inventory"]);
  assert.equal(unpaid.ok, false);
  assert.equal(unpaid.status, 402);

  const unknown = await buy("order_that_does_not_exist", ["inventory"]);
  assert.equal(unknown.ok, false);
  assert.equal(unknown.status, 502);
});

test("a payment for the wrong amount is kept for an admin, not approved", async () => {
  const result = await buy(order({ amount: 1 }), ["customers"]);

  assert.equal(result.ok, true);
  assert.equal(result.approved, false);
  assert.equal(result.reason, "amount_mismatch");
  assert.equal(result.request.status, "pending");
  assert.equal((await getActiveFeatures(tenantId)).includes("customers"), false);
});
