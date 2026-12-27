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
const { createSharedRun } = await import("../../../lib/growth/membership-shared-runs.js");
const { withdrawShare, cancelSharedRun, deleteSharedRun } = await import("../../../lib/growth/membership-shared-actions.js");
const { getAccountMemberships } = await import("../../../lib/growth/membership-account.js");
const { membershipPayableForOrder } = await import("../../../lib/growth/membership-discount.js");
const { getMembershipUsageDetail } = await import("../../../lib/growth/membership-shared-runs.js");
const { linkWalletEntries } = await import("../../../lib/growth/membership-wallet-link.js");
const { applyMembershipDiscount } = await import("../../../lib/growth/membership-discount.js");
const { getCounterMemberships } = await import("../../../lib/growth/membership-counter.js");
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

test("paying more than the plan price keeps it all as the membership's credit; a negative amount is zero", async () => {
  const { enroll } = await setup();
  const over = await enroll({ amountPaid: 5000 });
  const under = await (await setup()).enroll({ amountPaid: -50 });
  assert.deepEqual(await moneyOn(over.membership.id), { price: 5000, paid: 5000 });
  assert.equal(over.membership.due, 0);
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

  assert.deepEqual(await collect(100), { ok: true, amountPaid: 500, due: 500, extra: 0 });
  assert.deepEqual(await collect(500), { ok: true, amountPaid: 1000, due: 0, extra: 0 });
  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 1000 });
  assert.deepEqual(await collect(1), { ok: true, amountPaid: 1001, due: 0, extra: 1 });
});

test("paise do not leave a phantom due behind", async () => {
  const { enroll, tenantId } = await setup({ price: 100.3 });
  const { membership } = await enroll({ amountPaid: 100.1 });
  assert.equal(membership.due, 0.2);

  const result = await collectMembershipDue({ tenantId, membershipId: membership.id, amount: 0.2 });

  assert.deepEqual(result, { ok: true, amountPaid: 100.3, due: 0, extra: 0 });
  assert.deepEqual(await moneyOn(membership.id), { price: 100.3, paid: 100.3 });
});

test("bad amounts change nothing", async () => {
  const { enroll, tenantId } = await setup();
  const { membership } = await enroll({ amountPaid: 400 });

  for (const amount of [0, -10, Number.NaN, Number.POSITIVE_INFINITY, "abc", undefined, 0.001]) {
    const result = await collectMembershipDue({ tenantId, membershipId: membership.id, amount });
    assert.equal(result.ok, false, `amount ${amount} was accepted`);
  }

  assert.deepEqual(await moneyOn(membership.id), { price: 1000, paid: 400 });
});

test("more than the due clears it and the extra stays on the membership as credit", async () => {
  const { enroll, tenantId } = await setup();
  const { membership } = await enroll({ amountPaid: 400 });

  const result = await collectMembershipDue({ tenantId, membershipId: membership.id, amount: 1100 });

  assert.deepEqual(result, { ok: true, amountPaid: 1500, due: 0, extra: 500 });
  assert.deepEqual(await moneyOn(membership.id), { price: 1500, paid: 1500 });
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

test("two collections at once cannot take more from the wallet than it holds", async () => {
  const { enroll, tenantId, customerId } = await setup({ wallet: 2000 });
  const { membership } = await enroll({ amountPaid: 400 });
  await Promise.all(Array.from({ length: 10 }, () => db.query("SELECT pg_sleep(0.02)")));

  const results = await Promise.all(
    Array.from({ length: 5 }, () => collectMembershipDue({ tenantId, membershipId: membership.id, amount: 600, paymentType: "wallet" })),
  );

  /* Over-collection is allowed (it becomes credit), so the wallet balance is the limit: 3 x 600 fits in 2000, a 4th does not. */
  assert.equal(results.filter((result) => result.ok).length, 3);
  assert.equal(await balanceOf(customerId), 200);
  assert.deepEqual(await moneyOn(membership.id), { price: 2200, paid: 2200 });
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

/* ---------- individual and shared together ---------- */

async function secondCustomer(tenantId) {
  const id = `customer-${randomUUID()}`;
  await db.query(`INSERT INTO customers (id, "tenantId", phone, "walletBalance", "createdAt") VALUES ($1, $2, '+919800000002', 0, $3)`, [id, tenantId, now()]);
  return id;
}

async function shared({ price = 2000, amounts = [1200, 300], name = "Family" } = {}) {
  const base = await setup({ price });
  const otherId = await secondCustomer(base.tenantId);
  const create = (options = {}) =>
    createSharedRun({
      tenantId: base.tenantId,
      planId: base.planId,
      groupName: name,
      contributions: [
        { customerId: base.customerId, amount: amounts[0] },
        { customerId: otherId, amount: amounts[1] },
      ],
      ...options,
    });
  const result = await create();
  assert.equal(result.ok, true, result.error);
  const rows = (
    await db.query(`SELECT id, "customerId", "sharedRunId", "groupId" FROM customer_memberships WHERE "tenantId" = $1 AND "sharedRunId" IS NOT NULL`, [base.tenantId])
  ).rows;
  const mine = rows.find((row) => row.customerId === base.customerId);
  return { ...base, otherId, create, mine, runId: mine.sharedRunId };
}

test("a part-paid solo membership and a shared one show their own money", async () => {
  const { tenantId, customerId, planId } = await shared();
  const { membership } = await enrollCustomerInPlan({ tenantId, customerId, planId, amountPaid: 1200 });

  const { memberships } = await getAccountMemberships(tenantId, customerId);
  const solo = memberships.find((row) => row.id === membership.id);

  assert.equal(memberships.length, 2);
  assert.equal(solo.paid, 1200);
  assert.equal(solo.remaining, 1200);
  assert.equal(solo.due, 800);
});

test("withdrawing refunds the unused share to the wallet", async () => {
  const { tenantId, customerId, mine } = await shared();

  const result = await withdrawShare({ tenantId, membershipId: mine.id });

  assert.deepEqual(result, { ok: true, refunded: 1200 });
  assert.equal(await balanceOf(customerId), 1200);
  assert.deepEqual(await moneyOn(mine.id), { price: 0, paid: 0 });
  assert.equal((await withdrawShare({ tenantId, membershipId: mine.id })).ok, false);
  assert.equal(await balanceOf(customerId), 1200);
});

test("a group name is taken once per store, ignoring case and spaces", async () => {
  const { create } = await shared();
  const again = await create({ groupName: "  family " });
  assert.equal(again.ok, false);
  assert.match(again.error, /already exists/);
});

test("another store cannot renew, end or withdraw from this group", async () => {
  const { runId, mine } = await shared();
  const other = await setup({ price: 2000 });
  const tenantId = other.tenantId;

  const renewed = await createSharedRun({
    tenantId,
    planId: other.planId,
    renewRunId: runId,
    contributions: [{ customerId: other.customerId, amount: 100 }],
  });

  assert.equal(renewed.ok, false);
  assert.equal((await cancelSharedRun(tenantId, runId)).ok, false);
  assert.equal((await deleteSharedRun(tenantId, runId)).ok, false);
  assert.equal((await withdrawShare({ tenantId, membershipId: mine.id })).ok, false);
});

/* ---------- what a restricted plan may pay ---------- */

test("a restricted plan pays only for what it covers", async () => {
  const { enroll, planId } = await setup();
  const { membership } = await enroll();
  await db.query(`UPDATE membership_plans SET "applicableProductIds" = '["covered"]' WHERE id = $1`, [planId]);
  const order = { membershipId: membership.id, subtotal: 1000, membershipEligibleAmount: 400, membershipDiscount: 100 };

  assert.equal(await membershipPayableForOrder(order, 900), 300);
  assert.equal(await membershipPayableForOrder({ ...order, membershipEligibleAmount: 0, membershipDiscount: 0 }, 900), 0);
});

test("nobody can be enrolled into another store's group", async () => {
  const { mine } = await shared();
  const other = await setup();

  const result = await other.enroll({ groupId: mine.groupId });

  assert.equal(result.ok, false);
  assert.equal((await one(`SELECT COUNT(*)::int AS n FROM membership_group_members WHERE "groupId" = $1 AND "customerId" = $2`, [mine.groupId, other.customerId])).n, 0);
});

/* ---------- linked payments ---------- */

const paymentsOf = async (tenantId, id) =>
  (await getMembershipUsageDetail(tenantId, id)).payments.map((p) => `${p.reason} ${Number(p.amount)}`).sort();

test("each membership lists only its own wallet entries", async () => {
  const { enroll, tenantId, planId } = await setup({ wallet: 2000 });
  await db.query(`UPDATE membership_plans SET "walletCredit" = 50 WHERE id = $1`, [planId]);
  const first = await enroll({ paymentType: "wallet", amountPaid: 300 });
  const second = await enroll();

  assert.deepEqual(await paymentsOf(tenantId, first.membership.id), ["Membership - Gold 300", "Membership benefit - Gold 50"]);
  assert.deepEqual(await paymentsOf(tenantId, second.membership.id), ["Membership benefit - Gold 50"]);
});

test("old entries are linked only when there is no doubt which membership", async () => {
  const { enroll, tenantId, customerId } = await setup();
  const first = await enroll();
  const second = await enroll();
  await db.query(`UPDATE customer_memberships SET "createdAt" = '2020-01-01T00:00:00.000Z' WHERE id = $1`, [first.membership.id]);
  const entry = async (createdAt) => {
    const id = `txn-${randomUUID()}`;
    await db.query(
      `INSERT INTO wallet_transactions (id, "tenantId", "customerId", type, amount, reason, "createdAt")
       VALUES ($1, $2, $3, 'credit', 50, 'Membership benefit - Gold', $4)`,
      [id, tenantId, customerId, createdAt],
    );
    return id;
  };
  const atEnrolment = await entry("2020-01-01T00:00:01.000Z");
  const unrelated = await entry("2019-06-01T00:00:00.000Z");

  await linkWalletEntries(db);

  const linked = async (id) => (await one(`SELECT "membershipId" AS m FROM wallet_transactions WHERE id = $1`, [id])).m;
  assert.equal(await linked(atEnrolment), first.membership.id);
  assert.equal(await linked(unrelated), null);
  assert.ok(second.membership.id);
});

/* ---------- choosing at the counter ---------- */

test("the counter lists every usable membership and the chosen one is applied", async () => {
  const { enroll, tenantId, customerId } = await setup();
  const first = await enroll();
  const second = await enroll();

  const listed = await getCounterMemberships(tenantId, customerId);
  assert.deepEqual(listed.map((m) => m.id).sort(), [first.membership.id, second.membership.id].sort());

  const items = [{ productId: "coffee", qty: 1, unitPrice: 100 }];
  for (const membershipId of [first.membership.id, second.membership.id]) {
    const applied = await applyMembershipDiscount({ tenantId, customerId, items, applyMembership: true, membershipId });
    assert.equal(applied.membershipId, membershipId);
  }

  const other = await setup();
  const foreign = await other.enroll();
  const refused = await applyMembershipDiscount({ tenantId, customerId, items, applyMembership: true, membershipId: foreign.membership.id });
  assert.equal(refused.membershipId, null);
});
