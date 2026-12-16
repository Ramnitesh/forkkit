/*
 * Membership part payments, collecting what is due, refunds of part-paid
 * memberships and the saved loyalty settings, against a disposable database.
 * See database.test.mjs for how to run.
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
const { getLoyaltySettings } = await import("../../../lib/growth/wallet.js");
const { enrollCustomerInPlan, collectMembershipDue, deleteMembership, cleanupDuplicateEnrollments } = await import(
  "../../../lib/growth/membership-enrollment.js"
);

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

async function store() {
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(`INSERT INTO tenants (id, slug, name) VALUES ($1, $1, 'Store')`, [tenantId]);
  for (const featureKey of ["customers", "customerWallet"]) {
    const granted = await grantFeature({ tenantId, featureKey, isComp: true, adminNote: "test" });
    assert.equal(granted.ok, true, `${featureKey}: ${granted.error}`);
  }
  return tenantId;
}

async function setup({ price = 1000, wallet = 0 } = {}) {
  const tenantId = await store();
  const customerId = `customer-${randomUUID()}`;
  const planId = `plan-${randomUUID()}`;
  await db.query(`INSERT INTO customers (id, "tenantId", phone, "walletBalance", "createdAt") VALUES ($1, $2, '+919800000001', $3, $4)`, [
    customerId,
    tenantId,
    wallet,
    now(),
  ]);
  await db.query(`INSERT INTO membership_plans (id, "tenantId", name, price, "walletCredit", "createdAt") VALUES ($1, $2, 'Gold', $3, 0, $4)`, [
    planId,
    tenantId,
    price,
    now(),
  ]);
  const enroll = (options = {}) => enrollCustomerInPlan({ tenantId, customerId, planId, ...options });
  return { tenantId, customerId, planId, enroll };
}

const balanceOf = async (id) => Number((await one(`SELECT "walletBalance" AS b FROM customers WHERE id = $1`, [id])).b);

async function moneyOn(membershipId) {
  const row = await one(`SELECT "pricePaid", "amountPaid" FROM customer_memberships WHERE id = $1`, [membershipId]);
  return { price: Number(row.pricePaid), paid: Number(row.amountPaid) };
}

/* ---------- enrolling ---------- */

test("enrolling without an amount takes the full price", async () => {
  const { enroll } = await setup();
  const { ok, membership } = await enroll();
  assert.equal(ok, true);
  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 1000 });
  assert.equal(membership.due, 0);
});

test("a part payment keeps the price and records only what was received", async () => {
  const { enroll } = await setup();
  const { membership } = await enroll({ amountPaid: 400 });
  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 400 });
  assert.equal(membership.due, 600);
});

test("an amount outside 0..price is held to the range", async () => {
  const over = await (await setup()).enroll({ amountPaid: 5000 });
  const under = await (await setup()).enroll({ amountPaid: -50 });
  assert.equal(over.membership.amountPaid, 1000);
  assert.equal(under.membership.amountPaid, 0);
});

test("a wallet part payment debits only the part", async () => {
  const { enroll, customerId } = await setup({ wallet: 500 });
  const { ok } = await enroll({ paymentType: "wallet", amountPaid: 300 });
  assert.equal(ok, true);
  assert.equal(await balanceOf(customerId), 200);
});

test("a wallet too small for the amount enrols nobody", async () => {
  const { enroll, customerId } = await setup({ wallet: 100 });
  const result = await enroll({ paymentType: "wallet", amountPaid: 300 });
  assert.equal(result.ok, false);
  assert.equal(await balanceOf(customerId), 100);
  assert.equal((await one(`SELECT COUNT(*)::int AS n FROM customer_memberships WHERE "customerId" = $1`, [customerId])).n, 0);
});

/* ---------- collecting the due ---------- */

test("the due can be collected in parts until nothing is left", async () => {
  const { enroll, tenantId } = await setup();
  const { membership } = await enroll({ amountPaid: 400 });
  const collect = (amount) => collectMembershipDue({ tenantId, membershipId: membership.id, amount });

  assert.deepEqual(await collect(100), { ok: true, amountPaid: 500, due: 500 });
  assert.deepEqual(await collect(500), { ok: true, amountPaid: 1000, due: 0 });
  assert.equal((await collect(1)).ok, false);
  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 1000 });
});

test("paise do not leave a phantom due behind", async () => {
  const { enroll, tenantId } = await setup({ price: 100.3 });
  const { membership } = await enroll({ amountPaid: 100.1 });
  assert.equal(membership.due, 0.2);

  const result = await collectMembershipDue({ tenantId, membershipId: membership.id, amount: 0.2 });

  assert.deepEqual(result, { ok: true, amountPaid: 100.3, due: 0 });
  assert.deepEqual(await moneyOn(membership.id), { price: 100.3, paid: 100.3 });
});

test("bad amounts and overpayment change nothing", async () => {
  const { enroll, tenantId } = await setup();
  const { membership } = await enroll({ amountPaid: 400 });

  for (const amount of [0, -10, Number.NaN, Number.POSITIVE_INFINITY, "abc", undefined, 0.001, 600.01]) {
    const result = await collectMembershipDue({ tenantId, membershipId: membership.id, amount });
    assert.equal(result.ok, false, `amount ${amount} was accepted`);
  }

  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 400 });
});

test("collecting from the wallet debits it, and fails without the balance", async () => {
  const { enroll, tenantId, customerId } = await setup({ wallet: 250 });
  const { membership } = await enroll({ amountPaid: 0 });
  const collect = (amount) => collectMembershipDue({ tenantId, membershipId: membership.id, amount, paymentType: "wallet" });

  assert.equal((await collect(200)).ok, true);
  assert.equal((await collect(100)).ok, false);
  assert.equal(await balanceOf(customerId), 50);
  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 200 });
});

test("another store cannot collect on a membership", async () => {
  const { enroll } = await setup();
  const { membership } = await enroll({ amountPaid: 400 });
  const result = await collectMembershipDue({ tenantId: await store(), membershipId: membership.id, amount: 100 });
  assert.equal(result.ok, false);
  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 400 });
});

test("two collections at once cannot take more than is due", async () => {
  const { enroll, tenantId, customerId } = await setup({ wallet: 2000 });
  const { membership } = await enroll({ amountPaid: 400 });
  await Promise.all(Array.from({ length: 10 }, () => db.query("SELECT pg_sleep(0.02)")));

  const results = await Promise.all(
    Array.from({ length: 5 }, () => collectMembershipDue({ tenantId, membershipId: membership.id, amount: 600, paymentType: "wallet" })),
  );

  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(await balanceOf(customerId), 1400);
  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 1000 });
});

/* ---------- refunds ---------- */

test("deleting a part-paid wallet membership refunds only what was taken", async () => {
  const { enroll, tenantId, customerId } = await setup({ wallet: 1000 });
  const { membership } = await enroll({ paymentType: "wallet", amountPaid: 300 });

  assert.equal((await deleteMembership(tenantId, membership.id)).ok, true);
  assert.equal(await balanceOf(customerId), 1000);
});

test("duplicate clean-up refunds what the duplicate actually paid", async () => {
  const { enroll, tenantId, customerId } = await setup({ wallet: 1000 });
  await enroll({ paymentType: "wallet", amountPaid: 300 });
  await enroll({ paymentType: "wallet", amountPaid: 200 });
  /* The clean-up treats runs starting moments apart as one double submit. */
  await db.query(`UPDATE customer_memberships SET "startedAt" = $2 WHERE "customerId" = $1`, [customerId, now()]);

  await cleanupDuplicateEnrollments(tenantId);

  assert.equal(await balanceOf(customerId), 700);
});

/* ---------- loyalty settings ---------- */

test("a new store gets loyalty rules that change nothing", async () => {
  const settings = await getLoyaltySettings(await store());
  assert.equal(settings.redeemEnabled, true);
  assert.equal(settings.minOrderToEarn, 0);
  assert.equal(settings.minRedeemPoints, 0);
  assert.equal(settings.maxRedeemPercent, 100);
});

test("saved loyalty rules are read back", async () => {
  const tenantId = await store();
  await db.query(
    `UPDATE tenants SET "loyaltyRedeemEnabled" = false, "loyaltyMinOrderToEarn" = 250,
            "loyaltyMinRedeemPoints" = 40, "loyaltyMaxRedeemPercent" = 25 WHERE id = $1`,
    [tenantId],
  );
  const { redeemEnabled, minOrderToEarn, minRedeemPoints, maxRedeemPercent } = await getLoyaltySettings(tenantId);
  assert.deepEqual(
    { redeemEnabled, minOrderToEarn, minRedeemPoints, maxRedeemPercent },
    { redeemEnabled: false, minOrderToEarn: 250, minRedeemPoints: 40, maxRedeemPercent: 25 },
  );
});
