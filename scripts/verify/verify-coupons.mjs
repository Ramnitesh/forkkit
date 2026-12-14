/**
 * Live end-to-end check for Referral Rewards, including the payout.
 *
 * The bug this guards: a completed order paying a coupon reward twice. The
 * completion hook in app/api/(private)/business/orders/[id]/route.js is called
 * on every status change to completed, so an order that is completed, reopened
 * and completed again runs the payout path more than once. The
 * `sharerCreditedAt IS NULL` / `redeemerCreditedAt IS NULL` conditional
 * UPDATE claims in lib/growth/coupons.js are the only thing standing between that
 * and a doubled wallet credit.
 *
 * Covers the sharer side of the payout. The redeemer customer's bonus now
 * lands at bind time and is reversed on cancellation, which has its own
 * harness in scripts/verify/verify-coupon-immediate.mjs - this script seeds that
 * side of the coupon so the completion path has a realistic row to work on.
 *
 * Runs against a real tenant and a real database, creating its own throwaway
 * customers, order and coupon so it never disturbs seeded demo data. Every
 * row it creates is removed in the finally block.
 *
 * Usage: node --env-file=.env scripts/verify/verify-coupons.mjs
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`✅ PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`❌ FAIL  ${name}${detail ? ` - ${detail}` : ""}`);
  }
}

/* The pure rules are worth importing here too: the live run proves the
   plumbing, these prove the gate that the plumbing calls. */
const { evaluateQualification } = await import("../../lib/growth/coupon-rules.js");

const { default: pg } = await import("pg");
const { signToken } = await import("../../lib/auth/auth.js");
const { randomCodeBody } = await import("../../lib/growth/coupon-rules.js");

const db = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.PG_CONNECTION_STRING,
});

const SHARER_REWARD = 137;
const REDEEMER_REWARD = 71;
const ORDER_TOTAL = 999;

let tenantId = null;
let ownerId = null;
const createdCustomerIds = [];
const createdOrderIds = [];
let createdCouponId = null;
let originalProgram = null;
let originalActivation = null;

function api(token, path, init = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  }).then(async (res) => ({
    status: res.status,
    body: await res.json().catch(() => ({})),
  }));
}

async function ownerToken() {
  const { rows } = await db.query(
    `SELECT id, phone FROM users WHERE "tenantId" = $1 AND role = 'owner' AND "isActive" = true LIMIT 1`,
    [tenantId],
  );

  if (!rows[0]) throw new Error("No active owner for this tenant");

  ownerId = rows[0].id;

  return signToken({
    userId: ownerId,
    tenantId,
    role: "owner",
    phone: rows[0].phone,
    permissions: [],
  });
}

async function createCustomer(phone, name, couponCode = null) {
  const id = `verify-ref-${phone}`;

  createdCustomerIds.push(id);

  await db.query(
    `
      INSERT INTO customers (id, "tenantId", phone, name, "createdAt", "couponCode")
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT ("tenantId", phone) DO UPDATE SET name = EXCLUDED.name
    `,
    [id, tenantId, phone, name, new Date().toISOString(), couponCode],
  );

  return id;
}

async function walletBalance(customerId) {
  const { rows } = await db.query(
    `SELECT "walletBalance" FROM customers WHERE id = $1`,
    [customerId],
  );

  return Number(rows[0]?.walletBalance || 0);
}

async function couponRow(couponId) {
  const { rows } = await db.query(
    `SELECT * FROM customer_coupons WHERE id = $1`,
    [couponId],
  );

  return rows[0] || null;
}

try {
  /* ---------------------------------------------------------------
     SETUP - pick a tenant and grant it the feature directly.
     Activation normally happens through a paid feature request, which
     needs a platform admin; for a verification run a direct grant is
     fine and is undone in the finally block.
     --------------------------------------------------------------- */

  const { rows: tenantRows } = await db.query(
    `SELECT id FROM tenants ORDER BY id LIMIT 1`,
  );

  if (!tenantRows[0]) throw new Error("No tenants found - run the seed first");

  tenantId = tenantRows[0].id;

  const token = await ownerToken();

  const { rows: priorActivation } = await db.query(
    `SELECT * FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = 'coupons'`,
    [tenantId],
  );

  originalActivation = priorActivation[0] || null;

  await db.query(
    `
      INSERT INTO feature_activations (id, "tenantId", "featureKey", status, source, "startedAt", "createdAt", "updatedAt")
      VALUES ($1, $2, 'coupons', 'active', 'admin', $3, $3, $3)
      ON CONFLICT DO NOTHING
    `,
    [`verify-ref-feat-${Date.now()}`, tenantId, new Date().toISOString()],
  );

  await db.query(
    `UPDATE feature_activations SET status = 'active' WHERE "tenantId" = $1 AND "featureKey" = 'coupons'`,
    [tenantId],
  );

  const { rows: priorProgram } = await db.query(
    `SELECT * FROM coupon_programs WHERE "tenantId" = $1`,
    [tenantId],
  );

  originalProgram = priorProgram[0] || null;

  /* --- API surface ------------------------------------------------ */

  const programRes = await api(token, "/api/business/coupons/program");
  check(
    "GET program returns settings for an entitled tenant",
    programRes.status === 200 && programRes.body.program,
    `status ${programRes.status} ${JSON.stringify(programRes.body)}`,
  );

  const saveRes = await api(token, "/api/business/coupons/program", {
    method: "PUT",
    body: JSON.stringify({
      isActive: true,
      sharerRewardAmount: SHARER_REWARD,
      redeemerRewardAmount: REDEEMER_REWARD,
      minOrderValue: 100,
      attributionWindowDays: 30,
      qualifiesOn: "both",
      requirePaid: true,
    }),
  });

  check(
    "PUT program persists the tenant's reward amounts",
    saveRes.status === 200 &&
      saveRes.body.program?.sharerRewardAmount === SHARER_REWARD &&
      saveRes.body.program?.redeemerRewardAmount === REDEEMER_REWARD,
    JSON.stringify(saveRes.body),
  );

  const clampedRes = await api(token, "/api/business/coupons/program", {
    method: "PUT",
    body: JSON.stringify({ sharerRewardAmount: -5000 }),
  });

  check(
    "PUT program refuses to store a negative reward",
    clampedRes.status === 200 && clampedRes.body.program?.sharerRewardAmount === 0,
    JSON.stringify(clampedRes.body?.program),
  );

  /* Put the real amount back after the clamp probe. */
  await api(token, "/api/business/coupons/program", {
    method: "PUT",
    body: JSON.stringify({ sharerRewardAmount: SHARER_REWARD }),
  });

  /* --- Codes and binding ------------------------------------------ */

  const sharerId = await createCustomer("9000000001", "Verify Sharer");
  const redeemerId = await createCustomer("9000000002", "Verify Redeemer");

  await db.query(`UPDATE customers SET "walletBalance" = 0 WHERE id = ANY($1)`, [
    [sharerId, redeemerId],
  ]);

  /* Mint a code and bind the coupon with plain SQL, mirroring what
     lib/growth/coupons.js does. This script cannot import that module - its import
     chain uses extensionless specifiers that only webpack resolves - and the
     point here is to exercise the live HTTP payout path end to end. The
     decision rules it calls are imported from lib/growth/coupon-rules.js below, and
     the bind guards are covered by check-coupons.mjs.

     The seed must include the immediate redeemer-side credit, because that
     now happens inside bindCoupon. Leaving it out would model a coupon
     that predates the feature rather than one a real signup produces, and
     every assertion below about the redeemer customer's wallet would then be
     measuring the seed's fiction rather than the payout path. The immediate
     credit itself is covered end to end by verify-coupon-immediate.mjs. */
  const code = randomCodeBody();

  await db.query(
    `UPDATE customers SET "couponCode" = $2 WHERE id = $1`,
    [sharerId, code],
  );

  createdCouponId = `verify-ref-rel-${Date.now()}`;

  const boundAt = new Date().toISOString();

  await db.query(
    `
      INSERT INTO customer_coupons (
        id, "tenantId", "sharerCustomerId", "redeemerCustomerId",
        code, status,
        "sharerRewardAmount", "redeemerRewardAmount",
        "redeemerCreditedAt", "boundBy",
        "redeemedAt", "expiresAt", "createdAt"
      )
      VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,'customer',$8,$9,$8)
    `,
    [
      createdCouponId,
      tenantId,
      sharerId,
      redeemerId,
      code,
      SHARER_REWARD,
      REDEEMER_REWARD,
      boundAt,
      new Date(Date.now() + 30 * 86400000).toISOString(),
    ],
  );

  /* ...and the wallet row that goes with it. */
  await db.query(
    `
      INSERT INTO wallet_transactions (
        id, "tenantId", "customerId", type, amount,
        reason, "balanceAfter", "createdAt"
      )
      VALUES ($1,$2,$3,'credit',$4,'Coupon bonus',$4,$5)
    `,
    [`verify-ref-bonus-${Date.now()}`, tenantId, redeemerId, REDEEMER_REWARD, boundAt],
  );

  await db.query(
    `UPDATE customers SET "walletBalance" = $2 WHERE id = $1`,
    [redeemerId, REDEEMER_REWARD],
  );

  /* --- THE ORDER -------------------------------------------------- */

  const orderId = `verify-ref-order-${Date.now()}`;

  createdOrderIds.push(orderId);

  await db.query(
    `
      INSERT INTO orders (
        id, "tenantId", "customerId", mode, status,
        subtotal, "deliveryFee", total,
        "paymentType", "paymentStatus", "paymentAmount",
        items, "createdAt"
      )
      VALUES ($1,$2,$3,'delivery','pending',$4,0,$4,'cash','paid',$4,'[]'::jsonb,$5)
    `,
    [orderId, tenantId, redeemerId, ORDER_TOTAL, new Date().toISOString()],
  );

  const verdict = evaluateQualification({
    program: {
      sharerRewardAmount: SHARER_REWARD,
      redeemerRewardAmount: REDEEMER_REWARD,
      minOrderValue: 100,
      attributionWindowDays: 30,
      qualifiesOn: "both",
      requirePaid: true,
    },
    coupon: { status: "pending", redeemerCustomerId: redeemerId, expiresAt: null },
    order: {
      customerId: redeemerId,
      mode: "delivery",
      total: ORDER_TOTAL,
      paymentStatus: "paid",
      paymentAmount: ORDER_TOTAL,
    },
  });

  check("the seeded order passes the qualification gate", verdict.ok === true, JSON.stringify(verdict));

  /* --- COMPLETE THE ORDER → PAYOUT -------------------------------- */

  const completeRes = await api(token, `/api/business/orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "completed" }),
  });

  check(
    "completing the order succeeds",
    completeRes.status === 200 || completeRes.status === 409,
    `status ${completeRes.status} ${JSON.stringify(completeRes.body).slice(0, 200)}`,
  );

  const sharerBalance = await walletBalance(sharerId);
  const redeemerBalance = await walletBalance(redeemerId);

  check(
    "the sharer's wallet is credited exactly once",
    sharerBalance === SHARER_REWARD,
    `expected ${SHARER_REWARD}, got ${sharerBalance}`,
  );

  check(
    "the redeemer customer's bonus is untouched by completion",
    redeemerBalance === REDEEMER_REWARD,
    `expected ${REDEEMER_REWARD}, got ${redeemerBalance}`,
  );

  const credited = await couponRow(createdCouponId);

  check(
    "the coupon reaches the credited status",
    credited?.status === "credited",
    `status ${credited?.status}`,
  );

  check(
    "the qualifying order is snapshotted onto the coupon",
    credited?.qualifyingOrderId === orderId,
    `got ${credited?.qualifyingOrderId}`,
  );

  /*
   * The two sides now settle at different moments, so they are asserted
   * separately. Only the sharer's row is written at completion; the
   * redeemer customer's bonus was written at bind time, against no order.
   * A single combined "two rows" assertion would have passed either way and
   * so proved nothing about which side moved when.
   */
  const { rows: sharerLedger } = await db.query(
    `
      SELECT "customerId", amount, reason
      FROM wallet_transactions
      WHERE "orderId" = $1 AND reason = 'Coupon reward'
    `,
    [orderId],
  );

  check(
    "completion writes exactly one ledger row, for the sharer",
    sharerLedger.length === 1 && sharerLedger[0].customerId === sharerId,
    JSON.stringify(sharerLedger),
  );

  const { rows: bonusLedger } = await db.query(
    `
      SELECT "customerId", amount, reason, "orderId"
      FROM wallet_transactions
      WHERE "customerId" = $1 AND reason = 'Coupon bonus'
    `,
    [redeemerId],
  );

  check(
    "the redeemer customer's bonus is a single bind-time credit, not an order credit",
    bonusLedger.length === 1 &&
      Number(bonusLedger[0].amount) === REDEEMER_REWARD &&
      bonusLedger[0].orderId === null,
    JSON.stringify(bonusLedger),
  );

  check(
    "completion did NOT write a second redeemer-side credit",
    (await walletBalance(redeemerId)) === REDEEMER_REWARD,
    `got ${await walletBalance(redeemerId)}`,
  );

  /* --- THE DOUBLE-COMPLETE GUARD ---------------------------------- */

  await api(token, `/api/business/orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "completed" }),
  });

  const sharerAfter = await walletBalance(sharerId);
  const redeemerAfter = await walletBalance(redeemerId);

  check(
    "re-completing the same order does NOT credit the sharer twice",
    sharerAfter === SHARER_REWARD,
    `expected ${SHARER_REWARD}, got ${sharerAfter}`,
  );

  check(
    "re-completing the same order does NOT credit the redeemer customer again",
    redeemerAfter === REDEEMER_REWARD,
    `expected ${REDEEMER_REWARD}, got ${redeemerAfter}`,
  );

  const { rows: ledgerAfter } = await db.query(
    `
      SELECT COUNT(*)::int AS count
      FROM wallet_transactions
      WHERE "orderId" = $1 AND reason = 'Coupon reward'
    `,
    [orderId],
  );

  check(
    "no duplicate ledger rows after re-completion",
    ledgerAfter[0].count === 1,
    `got ${ledgerAfter[0].count}`,
  );

  /* --- A SECOND, UNRELATED ORDER PAYS NOTHING --------------------- */

  const otherOrderId = `verify-ref-order2-${Date.now()}`;
  const otherRedeemerId = await createCustomer("9000000003", "Verify Stranger");

  createdOrderIds.push(otherOrderId);

  await db.query(
    `
      INSERT INTO orders (
        id, "tenantId", "customerId", mode, status,
        subtotal, "deliveryFee", total,
        "paymentType", "paymentStatus", "paymentAmount",
        items, "createdAt"
      )
      VALUES ($1,$2,$3,'delivery','pending',$4,0,$4,'cash','paid',$4,'[]'::jsonb,$5)
    `,
    [otherOrderId, tenantId, otherRedeemerId, ORDER_TOTAL, new Date().toISOString()],
  );

  const sharerBeforeStranger = await walletBalance(sharerId);

  await api(token, `/api/business/orders/${otherOrderId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "completed" }),
  });

  check(
    "an unrelated customer's order leaves the sharer's wallet alone",
    (await walletBalance(sharerId)) === sharerBeforeStranger,
  );

  /* --- BUSINESS LIST SEES THE CREDITED COUPON -------------------- */

  const listAfter = await api(token, "/api/business/coupons?status=credited");
  const found = (listAfter.body.coupons || []).find(
    (row) => row.id === createdCouponId,
  );

  check(
    "the credited coupon appears in the business list",
    Boolean(found),
    `status ${listAfter.status}`,
  );

  check(
    "the list joins both customer names",
    Boolean(found?.sharerName) && Boolean(found?.redeemerName),
    JSON.stringify({ r: found?.sharerName, d: found?.redeemerName }),
  );

  check(
    "paid-out total counts the credited coupon",
    Number(listAfter.body.stats?.paidOut) >= SHARER_REWARD,
    `paidOut ${listAfter.body.stats?.paidOut}`,
  );

  /* --- THE ONCE-PER-ACCOUNT INVARIANT -------------------------------
     The OTP route binds a coupon for an EXISTING customer row, not only one
     it created itself, because guest checkout creates that row first via
     ensureCustomerRecord - and a friend who redeems usually checks out as a guest
     rather than signing up. That change is only safe while an account can
     still be attributed exactly once, which is what stops a customer re-running
     login to farm a fresh sharer's credit. Assert it against the live schema
     instead of trusting the comment above the bind. */

  const { rows: idx } = await db.query(
    `
      SELECT indexdef FROM pg_indexes
      WHERE tablename = 'customer_coupons'
        AND indexdef ILIKE '%UNIQUE%'
        AND indexdef LIKE '%redeemerCustomerId%'
    `,
  );

  check(
    "a customer can hold at most one coupon per tenant (unique index exists)",
    idx.length >= 1,
    `found ${idx.length}`,
  );

  check(
    "the unique index spans tenant AND redeemer customer",
    idx.some((r) => /tenantId/.test(r.indexdef) && /redeemerCustomerId/.test(r.indexdef)),
    idx[0]?.indexdef || "none",
  );

  /* Prove the constraint bites rather than only that it is declared. */
  const dupeCustomerId = `verify-ref-dupe-${Date.now()}`;

  createdCustomerIds.push(dupeCustomerId);

  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "createdAt") VALUES ($1,$2,$3,$4)`,
    [dupeCustomerId, tenantId, `9${Date.now().toString().slice(-9)}`, new Date().toISOString()],
  );

  const dupeSharerId = `verify-ref-dupe-ref-${Date.now()}`;

  createdCustomerIds.push(dupeSharerId);

  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "createdAt") VALUES ($1,$2,$3,$4)`,
    [dupeSharerId, tenantId, `8${Date.now().toString().slice(-9)}`, new Date().toISOString()],
  );

  const insertForDupe = () =>
    db.query(
      `
        INSERT INTO customer_coupons (
          id, "tenantId", "sharerCustomerId", "redeemerCustomerId",
          code, status, "sharerRewardAmount", "redeemerRewardAmount",
          "redeemedAt", "expiresAt", "createdAt"
        ) VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$8,$8)
      `,
      [
        `verify-ref-dupe-row-${Math.random().toString(36).slice(2, 10)}`,
        tenantId,
        dupeSharerId,
        dupeCustomerId,
        `DUPE${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        1,
        1,
        new Date().toISOString(),
      ],
    );

  let firstInsert = "ok";

  try {
    await insertForDupe();
  } catch (e) {
    firstInsert = e?.code || "error";
  }

  let secondInsert = "ok";

  try {
    await insertForDupe();
  } catch (e) {
    secondInsert = e?.code || "error";
  }

  check("the first attribution for an account is accepted", firstInsert === "ok", firstInsert);

  check(
    "a second attribution for the SAME account is refused by the database",
    secondInsert === "23505",
    `got ${secondInsert} - the once-per-account guard does not hold`,
  );

  /* A different account under the same sharer must still be allowed, or the
     index would be wrongly blocking the sharer rather than the redeemer. */
  const otherCustomerId = `verify-ref-dupe-other-${Date.now()}`;

  createdCustomerIds.push(otherCustomerId);

  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "createdAt") VALUES ($1,$2,$3,$4)`,
    [otherCustomerId, tenantId, `7${Date.now().toString().slice(-9)}`, new Date().toISOString()],
  );

  let siblingInsert = "ok";

  try {
    await db.query(
      `
        INSERT INTO customer_coupons (
          id, "tenantId", "sharerCustomerId", "redeemerCustomerId",
          code, status, "sharerRewardAmount", "redeemerRewardAmount",
          "redeemedAt", "expiresAt", "createdAt"
        ) VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$8,$8)
      `,
      [
        `verify-ref-dupe-sib-${Date.now()}`,
        tenantId,
        dupeSharerId,
        otherCustomerId,
        `SIB${Date.now().toString().slice(-6)}`,
        1,
        1,
        new Date().toISOString(),
      ],
    );
  } catch (e) {
    siblingInsert = e?.code || "error";
  }

  check(
    "a DIFFERENT account can still be linked to the same sharer",
    siblingInsert === "ok",
    `got ${siblingInsert}`,
  );
} catch (error) {
  failed += 1;
  console.log(`❌ FAIL  harness error - ${error?.message}`);
  console.error(error);
} finally {
  /* ---------------------------------------------------------------
     CLEANUP - remove every row this run created, then restore the
     tenant's coupon program and feature activation exactly as found.
     --------------------------------------------------------------- */

  try {
    /* The coupon tables only exist once ensureSchema() has run against this
       database. If the harness failed before the server created them, cleanup
       has nothing to remove and must not throw on the way out. */
    const { rows: tableCheck } = await db.query(
      `SELECT to_regclass('public.customer_coupons') IS NOT NULL AS present`,
    );

    const tablesExist = tableCheck[0]?.present === true;

    if (createdCouponId) {
      await db.query(`DELETE FROM customer_coupons WHERE id = $1`, [createdCouponId]);
    }

    if (createdOrderIds.length) {
      await db.query(`DELETE FROM orders WHERE id = ANY($1)`, [createdOrderIds]);
    }

    if (createdCustomerIds.length) {
      await db.query(
        `DELETE FROM wallet_transactions WHERE "customerId" = ANY($1)`,
        [createdCustomerIds],
      );

      if (tablesExist) {
        await db.query(
          `DELETE FROM customer_coupons WHERE "redeemerCustomerId" = ANY($1)`,
          [createdCustomerIds],
        );
      }

      await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [createdCustomerIds]);
    }

    if (originalProgram) {
      await db.query(
        `
          UPDATE coupon_programs
          SET "isActive" = $2,
              "sharerRewardAmount" = $3,
              "redeemerRewardAmount" = $4,
              "minOrderValue" = $5,
              "attributionWindowDays" = $6,
              "qualifiesOn" = $7,
              "requirePaid" = $8
          WHERE "tenantId" = $1
        `,
        [
          tenantId,
          originalProgram.isActive,
          originalProgram.sharerRewardAmount,
          originalProgram.redeemerRewardAmount,
          originalProgram.minOrderValue,
          originalProgram.attributionWindowDays,
          originalProgram.qualifiesOn,
          originalProgram.requirePaid,
        ],
      );
    } else if (tenantId && tablesExist) {
      await db.query(`DELETE FROM coupon_programs WHERE "tenantId" = $1`, [tenantId]);
    }

    if (!originalActivation && tenantId) {
      await db.query(
        `DELETE FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = 'coupons'`,
        [tenantId],
      );
    } else if (originalActivation) {
      await db.query(
        `UPDATE feature_activations SET status = $2 WHERE id = $1`,
        [originalActivation.id, originalActivation.status],
      );
    }

    console.log("\ncleanup done");
  } catch (cleanupError) {
    console.error("cleanup error:", cleanupError);
  }

  await db.end();

  console.log(`\n${passed} passed, ${failed} failed`);

  process.exit(failed === 0 ? 0 : 1);
}
