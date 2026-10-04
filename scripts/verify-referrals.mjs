/**
 * Live end-to-end check for Referral Rewards, including the payout.
 *
 * The bug this guards: a completed order paying a referral reward twice. The
 * completion hook in app/api/(private)/business/orders/[id]/route.js is called
 * on every status change to completed, so an order that is completed, reopened
 * and completed again runs the payout path more than once. The
 * `referrerCreditedAt IS NULL` / `referredCreditedAt IS NULL` conditional
 * UPDATE claims in lib/referrals.js are the only thing standing between that
 * and a doubled wallet credit.
 *
 * Covers the referrer side of the payout. The referred customer's bonus now
 * lands at bind time and is reversed on cancellation, which has its own
 * harness in scripts/verify-referral-immediate.mjs — this script seeds that
 * side of the referral so the completion path has a realistic row to work on.
 *
 * Runs against a real tenant and a real database, creating its own throwaway
 * customers, order and referral so it never disturbs seeded demo data. Every
 * row it creates is removed in the finally block.
 *
 * Usage: node --env-file=.env scripts/verify-referrals.mjs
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
    console.log(`❌ FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/* The pure rules are worth importing here too: the live run proves the
   plumbing, these prove the gate that the plumbing calls. */
const { evaluateQualification } = await import("../lib/referral-rules.js");

const { default: pg } = await import("pg");
const { signToken } = await import("../lib/auth.js");
const { randomCodeBody } = await import("../lib/referral-rules.js");

const db = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.PG_CONNECTION_STRING,
});

const REFERRER_REWARD = 137;
const REFERRED_REWARD = 71;
const ORDER_TOTAL = 999;

let tenantId = null;
let ownerId = null;
const createdCustomerIds = [];
const createdOrderIds = [];
let createdReferralId = null;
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

async function createCustomer(phone, name, referralCode = null) {
  const id = `verify-ref-${phone}`;

  createdCustomerIds.push(id);

  await db.query(
    `
      INSERT INTO customers (id, "tenantId", phone, name, "createdAt", "referralCode")
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT ("tenantId", phone) DO UPDATE SET name = EXCLUDED.name
    `,
    [id, tenantId, phone, name, new Date().toISOString(), referralCode],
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

async function referralRow(referralId) {
  const { rows } = await db.query(
    `SELECT * FROM customer_referrals WHERE id = $1`,
    [referralId],
  );

  return rows[0] || null;
}

try {
  /* ---------------------------------------------------------------
     SETUP — pick a tenant and grant it the feature directly.
     Activation normally happens through a paid feature request, which
     needs a platform admin; for a verification run a direct grant is
     fine and is undone in the finally block.
     --------------------------------------------------------------- */

  const { rows: tenantRows } = await db.query(
    `SELECT id FROM tenants ORDER BY id LIMIT 1`,
  );

  if (!tenantRows[0]) throw new Error("No tenants found — run the seed first");

  tenantId = tenantRows[0].id;

  const token = await ownerToken();

  const { rows: priorActivation } = await db.query(
    `SELECT * FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = 'referrals'`,
    [tenantId],
  );

  originalActivation = priorActivation[0] || null;

  await db.query(
    `
      INSERT INTO feature_activations (id, "tenantId", "featureKey", status, source, "startedAt", "createdAt", "updatedAt")
      VALUES ($1, $2, 'referrals', 'active', 'admin', $3, $3, $3)
      ON CONFLICT DO NOTHING
    `,
    [`verify-ref-feat-${Date.now()}`, tenantId, new Date().toISOString()],
  );

  await db.query(
    `UPDATE feature_activations SET status = 'active' WHERE "tenantId" = $1 AND "featureKey" = 'referrals'`,
    [tenantId],
  );

  const { rows: priorProgram } = await db.query(
    `SELECT * FROM referral_programs WHERE "tenantId" = $1`,
    [tenantId],
  );

  originalProgram = priorProgram[0] || null;

  /* --- API surface ------------------------------------------------ */

  const programRes = await api(token, "/api/business/referrals/program");
  check(
    "GET program returns settings for an entitled tenant",
    programRes.status === 200 && programRes.body.program,
    `status ${programRes.status} ${JSON.stringify(programRes.body)}`,
  );

  const saveRes = await api(token, "/api/business/referrals/program", {
    method: "PUT",
    body: JSON.stringify({
      isActive: true,
      referrerRewardAmount: REFERRER_REWARD,
      referredRewardAmount: REFERRED_REWARD,
      minOrderValue: 100,
      attributionWindowDays: 30,
      qualifiesOn: "both",
      requirePaid: true,
    }),
  });

  check(
    "PUT program persists the tenant's reward amounts",
    saveRes.status === 200 &&
      saveRes.body.program?.referrerRewardAmount === REFERRER_REWARD &&
      saveRes.body.program?.referredRewardAmount === REFERRED_REWARD,
    JSON.stringify(saveRes.body),
  );

  const clampedRes = await api(token, "/api/business/referrals/program", {
    method: "PUT",
    body: JSON.stringify({ referrerRewardAmount: -5000 }),
  });

  check(
    "PUT program refuses to store a negative reward",
    clampedRes.status === 200 && clampedRes.body.program?.referrerRewardAmount === 0,
    JSON.stringify(clampedRes.body?.program),
  );

  /* Put the real amount back after the clamp probe. */
  await api(token, "/api/business/referrals/program", {
    method: "PUT",
    body: JSON.stringify({ referrerRewardAmount: REFERRER_REWARD }),
  });

  /* --- Codes and binding ------------------------------------------ */

  const referrerId = await createCustomer("9000000001", "Verify Referrer");
  const referredId = await createCustomer("9000000002", "Verify Referred");

  await db.query(`UPDATE customers SET "walletBalance" = 0 WHERE id = ANY($1)`, [
    [referrerId, referredId],
  ]);

  /* Mint a code and bind the referral with plain SQL, mirroring what
     lib/referrals.js does. This script cannot import that module — its import
     chain uses extensionless specifiers that only webpack resolves — and the
     point here is to exercise the live HTTP payout path end to end. The
     decision rules it calls are imported from lib/referral-rules.js below, and
     the bind guards are covered by check-referrals.mjs.

     The seed must include the immediate referred-side credit, because that
     now happens inside bindReferral. Leaving it out would model a referral
     that predates the feature rather than one a real signup produces, and
     every assertion below about the referred customer's wallet would then be
     measuring the seed's fiction rather than the payout path. The immediate
     credit itself is covered end to end by verify-referral-immediate.mjs. */
  const code = randomCodeBody();

  await db.query(
    `UPDATE customers SET "referralCode" = $2 WHERE id = $1`,
    [referrerId, code],
  );

  createdReferralId = `verify-ref-rel-${Date.now()}`;

  const boundAt = new Date().toISOString();

  await db.query(
    `
      INSERT INTO customer_referrals (
        id, "tenantId", "referrerCustomerId", "referredCustomerId",
        code, status,
        "referrerRewardAmount", "referredRewardAmount",
        "referredCreditedAt", "boundBy",
        "referredAt", "expiresAt", "createdAt"
      )
      VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,'customer',$8,$9,$8)
    `,
    [
      createdReferralId,
      tenantId,
      referrerId,
      referredId,
      code,
      REFERRER_REWARD,
      REFERRED_REWARD,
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
      VALUES ($1,$2,$3,'credit',$4,'Referral bonus',$4,$5)
    `,
    [`verify-ref-bonus-${Date.now()}`, tenantId, referredId, REFERRED_REWARD, boundAt],
  );

  await db.query(
    `UPDATE customers SET "walletBalance" = $2 WHERE id = $1`,
    [referredId, REFERRED_REWARD],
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
    [orderId, tenantId, referredId, ORDER_TOTAL, new Date().toISOString()],
  );

  const verdict = evaluateQualification({
    program: {
      referrerRewardAmount: REFERRER_REWARD,
      referredRewardAmount: REFERRED_REWARD,
      minOrderValue: 100,
      attributionWindowDays: 30,
      qualifiesOn: "both",
      requirePaid: true,
    },
    referral: { status: "pending", referredCustomerId: referredId, expiresAt: null },
    order: {
      customerId: referredId,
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

  const referrerBalance = await walletBalance(referrerId);
  const referredBalance = await walletBalance(referredId);

  check(
    "the referrer's wallet is credited exactly once",
    referrerBalance === REFERRER_REWARD,
    `expected ${REFERRER_REWARD}, got ${referrerBalance}`,
  );

  check(
    "the referred customer's bonus is untouched by completion",
    referredBalance === REFERRED_REWARD,
    `expected ${REFERRED_REWARD}, got ${referredBalance}`,
  );

  const credited = await referralRow(createdReferralId);

  check(
    "the referral reaches the credited status",
    credited?.status === "credited",
    `status ${credited?.status}`,
  );

  check(
    "the qualifying order is snapshotted onto the referral",
    credited?.qualifyingOrderId === orderId,
    `got ${credited?.qualifyingOrderId}`,
  );

  /*
   * The two sides now settle at different moments, so they are asserted
   * separately. Only the referrer's row is written at completion; the
   * referred customer's bonus was written at bind time, against no order.
   * A single combined "two rows" assertion would have passed either way and
   * so proved nothing about which side moved when.
   */
  const { rows: referrerLedger } = await db.query(
    `
      SELECT "customerId", amount, reason
      FROM wallet_transactions
      WHERE "orderId" = $1 AND reason = 'Referral reward'
    `,
    [orderId],
  );

  check(
    "completion writes exactly one ledger row, for the referrer",
    referrerLedger.length === 1 && referrerLedger[0].customerId === referrerId,
    JSON.stringify(referrerLedger),
  );

  const { rows: bonusLedger } = await db.query(
    `
      SELECT "customerId", amount, reason, "orderId"
      FROM wallet_transactions
      WHERE "customerId" = $1 AND reason = 'Referral bonus'
    `,
    [referredId],
  );

  check(
    "the referred customer's bonus is a single bind-time credit, not an order credit",
    bonusLedger.length === 1 &&
      Number(bonusLedger[0].amount) === REFERRED_REWARD &&
      bonusLedger[0].orderId === null,
    JSON.stringify(bonusLedger),
  );

  check(
    "completion did NOT write a second referred-side credit",
    (await walletBalance(referredId)) === REFERRED_REWARD,
    `got ${await walletBalance(referredId)}`,
  );

  /* --- THE DOUBLE-COMPLETE GUARD ---------------------------------- */

  await api(token, `/api/business/orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "completed" }),
  });

  const referrerAfter = await walletBalance(referrerId);
  const referredAfter = await walletBalance(referredId);

  check(
    "re-completing the same order does NOT credit the referrer twice",
    referrerAfter === REFERRER_REWARD,
    `expected ${REFERRER_REWARD}, got ${referrerAfter}`,
  );

  check(
    "re-completing the same order does NOT credit the referred customer again",
    referredAfter === REFERRED_REWARD,
    `expected ${REFERRED_REWARD}, got ${referredAfter}`,
  );

  const { rows: ledgerAfter } = await db.query(
    `
      SELECT COUNT(*)::int AS count
      FROM wallet_transactions
      WHERE "orderId" = $1 AND reason = 'Referral reward'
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
  const otherReferredId = await createCustomer("9000000003", "Verify Stranger");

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
    [otherOrderId, tenantId, otherReferredId, ORDER_TOTAL, new Date().toISOString()],
  );

  const referrerBeforeStranger = await walletBalance(referrerId);

  await api(token, `/api/business/orders/${otherOrderId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "completed" }),
  });

  check(
    "an unrelated customer's order leaves the referrer's wallet alone",
    (await walletBalance(referrerId)) === referrerBeforeStranger,
  );

  /* --- BUSINESS LIST SEES THE CREDITED REFERRAL -------------------- */

  const listAfter = await api(token, "/api/business/referrals?status=credited");
  const found = (listAfter.body.referrals || []).find(
    (row) => row.id === createdReferralId,
  );

  check(
    "the credited referral appears in the business list",
    Boolean(found),
    `status ${listAfter.status}`,
  );

  check(
    "the list joins both customer names",
    Boolean(found?.referrerName) && Boolean(found?.referredName),
    JSON.stringify({ r: found?.referrerName, d: found?.referredName }),
  );

  check(
    "paid-out total counts the credited referral",
    Number(listAfter.body.stats?.paidOut) >= REFERRER_REWARD,
    `paidOut ${listAfter.body.stats?.paidOut}`,
  );

  /* --- THE ONCE-PER-ACCOUNT INVARIANT -------------------------------
     The OTP route binds a referral for an EXISTING customer row, not only one
     it created itself, because guest checkout creates that row first via
     ensureCustomerRecord — and a referred friend usually checks out as a guest
     rather than signing up. That change is only safe while an account can
     still be attributed exactly once, which is what stops a customer re-running
     login to farm a fresh referrer's credit. Assert it against the live schema
     instead of trusting the comment above the bind. */

  const { rows: idx } = await db.query(
    `
      SELECT indexdef FROM pg_indexes
      WHERE tablename = 'customer_referrals'
        AND indexdef ILIKE '%UNIQUE%'
        AND indexdef LIKE '%referredCustomerId%'
    `,
  );

  check(
    "a customer can hold at most one referral per tenant (unique index exists)",
    idx.length >= 1,
    `found ${idx.length}`,
  );

  check(
    "the unique index spans tenant AND referred customer",
    idx.some((r) => /tenantId/.test(r.indexdef) && /referredCustomerId/.test(r.indexdef)),
    idx[0]?.indexdef || "none",
  );

  /* Prove the constraint bites rather than only that it is declared. */
  const dupeCustomerId = `verify-ref-dupe-${Date.now()}`;

  createdCustomerIds.push(dupeCustomerId);

  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "createdAt") VALUES ($1,$2,$3,$4)`,
    [dupeCustomerId, tenantId, `9${Date.now().toString().slice(-9)}`, new Date().toISOString()],
  );

  const dupeReferrerId = `verify-ref-dupe-ref-${Date.now()}`;

  createdCustomerIds.push(dupeReferrerId);

  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "createdAt") VALUES ($1,$2,$3,$4)`,
    [dupeReferrerId, tenantId, `8${Date.now().toString().slice(-9)}`, new Date().toISOString()],
  );

  const insertForDupe = () =>
    db.query(
      `
        INSERT INTO customer_referrals (
          id, "tenantId", "referrerCustomerId", "referredCustomerId",
          code, status, "referrerRewardAmount", "referredRewardAmount",
          "referredAt", "expiresAt", "createdAt"
        ) VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$8,$8)
      `,
      [
        `verify-ref-dupe-row-${Math.random().toString(36).slice(2, 10)}`,
        tenantId,
        dupeReferrerId,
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
    `got ${secondInsert} — the once-per-account guard does not hold`,
  );

  /* A different account under the same referrer must still be allowed, or the
     index would be wrongly blocking the referrer rather than the referred. */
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
        INSERT INTO customer_referrals (
          id, "tenantId", "referrerCustomerId", "referredCustomerId",
          code, status, "referrerRewardAmount", "referredRewardAmount",
          "referredAt", "expiresAt", "createdAt"
        ) VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$8,$8)
      `,
      [
        `verify-ref-dupe-sib-${Date.now()}`,
        tenantId,
        dupeReferrerId,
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
    "a DIFFERENT account can still be referred by the same referrer",
    siblingInsert === "ok",
    `got ${siblingInsert}`,
  );
} catch (error) {
  failed += 1;
  console.log(`❌ FAIL  harness error — ${error?.message}`);
  console.error(error);
} finally {
  /* ---------------------------------------------------------------
     CLEANUP — remove every row this run created, then restore the
     tenant's referral program and feature activation exactly as found.
     --------------------------------------------------------------- */

  try {
    /* The referral tables only exist once ensureSchema() has run against this
       database. If the harness failed before the server created them, cleanup
       has nothing to remove and must not throw on the way out. */
    const { rows: tableCheck } = await db.query(
      `SELECT to_regclass('public.customer_referrals') IS NOT NULL AS present`,
    );

    const tablesExist = tableCheck[0]?.present === true;

    if (createdReferralId) {
      await db.query(`DELETE FROM customer_referrals WHERE id = $1`, [createdReferralId]);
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
          `DELETE FROM customer_referrals WHERE "referredCustomerId" = ANY($1)`,
          [createdCustomerIds],
        );
      }

      await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [createdCustomerIds]);
    }

    if (originalProgram) {
      await db.query(
        `
          UPDATE referral_programs
          SET "isActive" = $2,
              "referrerRewardAmount" = $3,
              "referredRewardAmount" = $4,
              "minOrderValue" = $5,
              "attributionWindowDays" = $6,
              "qualifiesOn" = $7,
              "requirePaid" = $8
          WHERE "tenantId" = $1
        `,
        [
          tenantId,
          originalProgram.isActive,
          originalProgram.referrerRewardAmount,
          originalProgram.referredRewardAmount,
          originalProgram.minOrderValue,
          originalProgram.attributionWindowDays,
          originalProgram.qualifiesOn,
          originalProgram.requirePaid,
        ],
      );
    } else if (tenantId && tablesExist) {
      await db.query(`DELETE FROM referral_programs WHERE "tenantId" = $1`, [tenantId]);
    }

    if (!originalActivation && tenantId) {
      await db.query(
        `DELETE FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = 'referrals'`,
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
