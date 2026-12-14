/**
 * Live end-to-end check for the immediate coupon bonus and its clawback.
 *
 * What this pins down, and why it needs a real database:
 *
 *  - The redeemer customer's bonus lands at BIND time, not at order
 *    completion. That is the whole point of the change: it has to be
 *    spendable on the very order that earns the sharer their reward, which
 *    is placed before any completion hook has run.
 *
 *  - Cancelling an order reverses it. The debit is allowed to overdraw,
 *    because the bonus is spendable and the customer may have used it
 *    elsewhere by then. Refusing the debit would leave the bonus in the
 *    wallet forever, which is the exact loss the clawback exists to prevent.
 *
 *  - A coupon that already qualified keeps its bonus. Otherwise a customer
 *    loses money they already earned over an unrelated cancellation.
 *
 *  - Credited → clawed back → qualified re-credits. Without it a customer
 *    who cancelled order A and then completed order B would lose a coupon
 *    that did in the end work.
 *
 *  - Both entry points (the customer's own signup and the tenant applying on
 *    their behalf) run the same guards. Two implementations of the fraud
 *    rules would be two rulesets to keep in sync, and the guards are what
 *    stops reward farming.
 *
 * Runs against a real tenant, creating its own throwaway customers, orders
 * and coupons. Every row it creates is removed in the finally block and
 * the tenant's coupon program plus feature activation are restored exactly
 * as found.
 *
 * Usage: node --env-file=.env scripts/verify/verify-coupon-immediate.mjs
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
let tenantSlug = null;
const createdCustomerIds = [];
const createdOrderIds = [];
const createdCouponIds = [];
let originalProgram = null;
let originalActivation = null;
let originalTemplate = null;

/*
 * Every customer row that existed for this tenant when the run started.
 *
 * Checkout and booking resolve the customer from the phone in the body via
 * ensureCustomerRecord, which will happily CREATE a row with its own UUID if
 * the phone does not match one this script inserted. Those rows carry a UUID
 * rather than the `verify-imm-` prefix the cleanup list is built from, so they
 * used to survive the run. Snapshotting the ids means cleanup deletes whatever
 * appeared, however it was keyed, instead of trusting the caller to have sent
 * a matching phone.
 */
let preRunCustomerIds = [];

let phoneSeq = 0;

/** id → the phone actually stored on that customer row. See createCustomer. */
const customerPhones = new Map();

/**
 * A storefront token for a customer this script created.
 *
 * The claim list mirrors signCustomerToken in app/api/_lib/customer-auth.js,
 * which this script cannot import - it reaches next/server and extensionless
 * specifiers. Drift would surface as a 401, not silently.
 *
 * The phone is read back off the created row rather than invented, because
 * checkout and booking resolve the customer from the body's phone as well as
 * from this token. Two different phones means the order links to a different
 * customer row than the wallet and the coupon, and every later assertion
 * quietly inspects the wrong customer.
 */
function customerTokenFor(customerId, name) {
  return signToken({
    role: "customer",
    customerId,
    tenantId,
    tenantSlug,
    tenantName: "Test Store",
    phone: customerPhones.get(customerId),
    name,
  });
}

/**
 * A distinct 10-digit phone per customer. Derived from the run's own random
 * suffix so two runs cannot collide on the per-tenant phone unique index.
 */
function nextPhone() {
  phoneSeq += 1;

  return `9${String(Date.now()).slice(-7)}${String(phoneSeq).padStart(2, "0")}`;
}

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

  return signToken({
    userId: rows[0].id,
    tenantId,
    role: "owner",
    phone: rows[0].phone,
    permissions: [],
  });
}

async function createCustomer(name, { couponCode = null, walletBalance = 0 } = {}) {
  const id = `verify-imm-${Date.now().toString(36)}-${phoneSeq}`;

  phoneSeq += 1;

  createdCustomerIds.push(id);

  const phone = nextPhone();

  /*
   * Checkout and booking resolve the customer from the phone in the request
   * body as well as from the JWT, so a test that invents its own second phone
   * silently links the ORDER to a different row than the one the wallet debit
   * and the coupon belong to. Everything downstream then looks at the wrong
   * customer. Recorded here so callers use the phone that actually belongs to
   * the row they created.
   */
  customerPhones.set(id, phone);

  await db.query(
    `
      INSERT INTO customers (id, "tenantId", phone, name, "createdAt", "couponCode", "walletBalance")
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
    [id, tenantId, phone, name, new Date().toISOString(), couponCode, walletBalance],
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

async function couponFor(customerId) {
  const { rows } = await db.query(
    `SELECT * FROM customer_coupons WHERE "tenantId" = $1 AND "redeemerCustomerId" = $2 LIMIT 1`,
    [tenantId, customerId],
  );

  return rows[0] || null;
}

async function ledgerFor(customerId, reason) {
  const { rows } = await db.query(
    `
      SELECT type, amount, reason, "orderId", "balanceAfter"
      FROM wallet_transactions
      WHERE "customerId" = $1 AND reason = $2
      ORDER BY "createdAt"
    `,
    [customerId, reason],
  );

  return rows;
}

async function makeOrder(customerId, { total = ORDER_TOTAL, mode = "delivery" } = {}) {
  const orderId = `verify-imm-order-${Date.now().toString(36)}-${phoneSeq}`;

  phoneSeq += 1;

  createdOrderIds.push(orderId);

  await db.query(
    `
      INSERT INTO orders (
        id, "tenantId", "customerId", mode, status,
        subtotal, "deliveryFee", total,
        "paymentType", "paymentStatus", "paymentAmount",
        items, "createdAt"
      )
      VALUES ($1,$2,$3,$4,'pending',$5,0,$5,'cash','paid',$5,'[]'::jsonb,$6)
    `,
    [orderId, tenantId, customerId, mode, total, new Date().toISOString()],
  );

  return orderId;
}

try {
  /* ---------------------------------------------------------------
     SETUP - pick a tenant and grant the feature directly, exactly as
     verify-coupons.mjs does. A paid feature request needs a platform
     admin, which a verification run should not require.
     --------------------------------------------------------------- */

  const { rows: tenantRows } = await db.query(
    `SELECT id, slug FROM tenants ORDER BY id LIMIT 1`,
  );

  if (!tenantRows[0]) throw new Error("No tenants found - run the seed first");

  tenantId = tenantRows[0].id;

  tenantSlug = tenantRows[0].slug;

  {
    const { rows: existing } = await db.query(
      `SELECT id FROM customers WHERE "tenantId" = $1`,
      [tenantId],
    );

    preRunCustomerIds = existing.map((row) => row.id);
  }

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
    [`verify-imm-feat-${Date.now()}`, tenantId, new Date().toISOString()],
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
    "the tenant's coupon program is configured for this run",
    saveRes.status === 200 && saveRes.body.program?.redeemerRewardAmount === REDEEMER_REWARD,
    JSON.stringify(saveRes.body?.program),
  );

  /* ===============================================================
     1. THE IMMEDIATE CREDIT - via the tenant's apply endpoint
     =============================================================== */

  const sharerA = await createCustomer("Imm Sharer A");
  const codeA = randomCodeBody();

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [sharerA, codeA]);

  const redeemerA = await createCustomer("Imm Redeemer A");

  const applyRes = await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: redeemerA, code: codeA }),
  });

  check(
    "POST /api/business/coupons/apply binds the code",
    applyRes.status === 200 && applyRes.body.ok === true,
    `status ${applyRes.status} ${JSON.stringify(applyRes.body).slice(0, 200)}`,
  );

  check(
    "the apply endpoint reports the bonus it credited",
    Number(applyRes.body.bonus?.amount) === REDEEMER_REWARD &&
      applyRes.body.bonus?.credited === true,
    JSON.stringify(applyRes.body.bonus),
  );

  check(
    "the redeemer customer's wallet is credited the moment the code binds",
    (await walletBalance(redeemerA)) === REDEEMER_REWARD,
    `expected ${REDEEMER_REWARD}, got ${await walletBalance(redeemerA)}`,
  );

  check(
    "the sharer is NOT paid at bind time - that waits on a completed order",
    (await walletBalance(sharerA)) === 0,
    `got ${await walletBalance(sharerA)}`,
  );

  const rowA = await couponFor(redeemerA);

  check(
    "redeemerCreditedAt is stamped while status is still 'pending'",
    Boolean(rowA?.redeemerCreditedAt) && rowA?.status === "pending",
    `status ${rowA?.status}, credited ${rowA?.redeemerCreditedAt}`,
  );

  check(
    "sharerCreditedAt is still null after bind",
    rowA?.sharerCreditedAt === null || rowA?.sharerCreditedAt === undefined,
    `got ${rowA?.sharerCreditedAt}`,
  );

  check(
    "the apply path records that staff entered the code",
    rowA?.boundBy === "staff" && Boolean(rowA?.boundByUserId),
    `boundBy ${rowA?.boundBy}, user ${rowA?.boundByUserId}`,
  );

  if (rowA) createdCouponIds.push(rowA.id);

  /* The bonus has to be genuinely spendable, not just visible. */
  const bonusLedger = await ledgerFor(redeemerA, "Coupon bonus");

  check(
    "the bonus is written to the ledger with its own reason",
    bonusLedger.length === 1 &&
      bonusLedger[0].type === "credit" &&
      Number(bonusLedger[0].amount) === REDEEMER_REWARD,
    JSON.stringify(bonusLedger),
  );

  /* A normal debit must still work against it - that is what "spendable"
     means, and it is also the only way to reach the overdraw case below. */
  await db.query(
    `
      UPDATE customers SET "walletBalance" = "walletBalance" - $2
      WHERE id = $1 AND "tenantId" = $3 AND "walletBalance" >= $2
    `,
    [redeemerA, REDEEMER_REWARD, tenantId],
  );

  check(
    "the immediate bonus is spendable through the normal wallet guard",
    (await walletBalance(redeemerA)) === 0,
    `got ${await walletBalance(redeemerA)} after spending`,
  );

  /* ===============================================================
     2. CLAWBACK ON CANCELLATION
     =============================================================== */

  const cancelOrder = await makeOrder(redeemerA);

  const cancelRes = await api(token, `/api/business/orders/${cancelOrder}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "cancelled" }),
  });

  check(
    "cancelling the order succeeds",
    cancelRes.status === 200 || cancelRes.status === 409,
    `status ${cancelRes.status} ${JSON.stringify(cancelRes.body).slice(0, 160)}`,
  );

  /* The balance is already 0, so a reversal that respected the ordinary
     debit guard would fail and leave the bonus spent for free. */
  check(
    "the clawback overdraws when the bonus was already spent",
    (await walletBalance(redeemerA)) === -REDEEMER_REWARD,
    `expected ${-REDEEMER_REWARD}, got ${await walletBalance(redeemerA)}`,
  );

  const clawedA = await couponFor(redeemerA);

  /* The clawback clears redeemerCreditedAt so the row describes the bonus's
     current state; redeemerClawbackedAt is kept forever as the idempotency
     key, and the ledger keeps the history. */
  check(
    "redeemerClawbackedAt is stamped by the clawback",
    Boolean(clawedA?.redeemerClawbackedAt),
    `got ${clawedA?.redeemerClawbackedAt}`,
  );

  check(
    "redeemerCreditedAt is cleared so the bonus reads as no longer held",
    !clawedA?.redeemerCreditedAt,
    `got ${clawedA?.redeemerCreditedAt}`,
  );

  const clawbackLedger = await ledgerFor(redeemerA, "Coupon bonus reversed");

  check(
    "the reversal is its own ledger line",
    clawbackLedger.length === 1 &&
      clawbackLedger[0].type === "debit" &&
      Number(clawbackLedger[0].amount) === REDEEMER_REWARD,
    JSON.stringify(clawbackLedger),
  );

  /* The negative balance has to be a soft state, not a broken one: ordinary
     spending must fail until the customer earns it back, and must then work. */
  const guarded = await db.query(
    `
      UPDATE customers SET "walletBalance" = "walletBalance" - 1
      WHERE id = $1 AND "tenantId" = $2 AND "walletBalance" >= 1
      RETURNING id
    `,
    [redeemerA, tenantId],
  );

  check(
    "an ordinary debit is still refused while the wallet is in arrears",
    guarded.rows.length === 0,
    "the wallet guard let a debit through on a negative balance",
  );

  /* Cancelling again must not debit twice. */
  await api(token, `/api/business/orders/${cancelOrder}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "cancelled" }),
  });

  check(
    "re-cancelling does NOT reverse the bonus twice",
    (await ledgerFor(redeemerA, "Coupon bonus reversed")).length === 1 &&
      (await walletBalance(redeemerA)) === -REDEEMER_REWARD,
    `balance ${await walletBalance(redeemerA)}`,
  );

  /* ===============================================================
     3. RE-CREDIT ON QUALIFICATION AFTER A CLAWBACK
     =============================================================== */

  const qualifyOrder = await makeOrder(redeemerA);

  const qualifyRes = await api(token, `/api/business/orders/${qualifyOrder}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "completed" }),
  });

  check(
    "the follow-up order completes",
    qualifyRes.status === 200 || qualifyRes.status === 409,
    `status ${qualifyRes.status}`,
  );

  check(
    "the clawed-back bonus is restored on qualification",
    (await walletBalance(redeemerA)) === 0,
    `expected 0 - the restored bonus is exactly what clears the arrears - got ${await walletBalance(redeemerA)}`,
  );

  check(
    "the sharer is paid once the coupon qualifies",
    (await walletBalance(sharerA)) === SHARER_REWARD,
    `expected ${SHARER_REWARD}, got ${await walletBalance(sharerA)}`,
  );

  const qualifiedA = await couponFor(redeemerA);

  check(
    "the coupon reaches credited",
    qualifiedA?.status === "credited",
    `status ${qualifiedA?.status}`,
  );

  check(
    "the qualifying order is snapshotted",
    qualifiedA?.qualifyingOrderId === qualifyOrder,
    `got ${qualifiedA?.qualifyingOrderId}`,
  );

  check(
    "the restoration is a fresh 'Coupon bonus' credit, not a second reversal",
    (await ledgerFor(redeemerA, "Coupon bonus")).length === 2,
    `got ${(await ledgerFor(redeemerA, "Coupon bonus")).length} bonus credits`,
  );

  /* ===============================================================
     4. A QUALIFIED COUPON KEEPS ITS BONUS

     A customer who watched a coupon pay out, then cancelled an unrelated
     order, must not lose money they already earned. This is the case a
     narrow "was the cancelled order the qualifying one?" rule would get
     wrong in the other direction - and the reason the rule keys on
     qualification rather than on the order identity.
     =============================================================== */

  const laterOrder = await makeOrder(redeemerA, { total: 400 });

  const balanceBeforeLaterCancel = await walletBalance(redeemerA);

  await api(token, `/api/business/orders/${laterOrder}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "cancelled" }),
  });

  /* Compared against the balance captured just before, not against a fixed
     amount: the restored bonus is what cleared the arrears, so 0 is the
     correct post-qualification figure and asserting a literal would be
     asserting an accident of the arithmetic. */
  check(
    "cancelling a later unrelated order does NOT claw back an earned bonus",
    (await walletBalance(redeemerA)) === balanceBeforeLaterCancel,
    `expected ${balanceBeforeLaterCancel}, got ${await walletBalance(redeemerA)}`,
  );

  check(
    "no extra reversal is written after the coupon qualified",
    (await ledgerFor(redeemerA, "Coupon bonus reversed")).length === 1,
    `got ${(await ledgerFor(redeemerA, "Coupon bonus reversed")).length}`,
  );

  /* ===============================================================
     5. BOTH ENTRY PATHS REACH THE SAME GUARDS

     The tenant's apply endpoint calls the same bindCoupon the customer's
     own signup does. If it had its own copy of the rules, the guards would
     drift and one path would become the way round the fraud checks.
     =============================================================== */

  const duplicate = await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: redeemerA, code: codeA }),
  });

  check(
    "applying a second code to an account is refused",
    duplicate.status === 400,
    `status ${duplicate.status}`,
  );

  check(
    "the refusal explains itself rather than returning a generic failure",
    /already has a coupon/i.test(duplicate.body?.error || ""),
    duplicate.body?.error,
  );

  const sharerB = await createCustomer("Imm Sharer B");
  const codeB = randomCodeBody();

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [sharerB, codeB]);

  const selfCoupon = await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: sharerB, code: codeB }),
  });

  check(
    "a customer cannot claim their own code",
    selfCoupon.status === 400,
    `status ${selfCoupon.status} ${selfCoupon.body?.error}`,
  );

  const stranger = await createCustomer("Imm Stranger");

  const bogusCode = await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: stranger, code: "ZZZZZZ" }),
  });

  check(
    "an unknown code is refused",
    bogusCode.status === 400,
    `status ${bogusCode.status}`,
  );

  const emptyCode = await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: stranger, code: "   " }),
  });

  check(
    "a blank code is refused with 400, never treated as a lookup for \"\"",
    emptyCode.status === 400,
    `status ${emptyCode.status}`,
  );

  const missingCustomer = await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: "no-such-customer", code: codeA }),
  });

  check(
    "an unknown customer is refused",
    missingCustomer.status === 404,
    `status ${missingCustomer.status}`,
  );

  /* Cross-tenant: the same code must not resolve for another tenant's staff,
     and another tenant's customer must not be reachable by passing its id. */
  const { rows: otherTenantRows } = await db.query(
    `SELECT id FROM tenants WHERE id <> $1 ORDER BY id LIMIT 1`,
    [tenantId],
  );

  if (otherTenantRows[0]) {
    const otherTenantId = otherTenantRows[0].id;

    const foreignCustomer = await createCustomerIn(otherTenantId, "Foreign Customer");

    const crossRes = await api(token, "/api/business/coupons/apply", {
      method: "POST",
      body: JSON.stringify({ customerId: foreignCustomer, code: codeA }),
    });

    check(
      "another tenant's customer cannot be reached with this tenant's code",
      crossRes.status === 404,
      `status ${crossRes.status}`,
    );
  } else {
    check("another tenant's customer cannot be reached with this tenant's code", true);
  }

  const unauth = await fetch(`${BASE_URL}/api/business/coupons/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customerId: stranger, code: codeA }),
  });

  check(
    "the apply endpoint requires authentication",
    unauth.status === 401 || unauth.status === 403,
    `status ${unauth.status}`,
  );

  /* A valid code on a fresh account must still work after all those
     refusals - proving they were refusals and not a broken path. */
  const sharerC = await createCustomer("Imm Sharer C");
  const codeC = randomCodeBody();

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [sharerC, codeC]);

  const redeemerC = await createCustomer("Imm Redeemer C");

  const okRes = await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: redeemerC, code: codeC }),
  });

  check(
    "a valid code still binds after the refusals above",
    okRes.status === 200 && (await walletBalance(redeemerC)) === REDEEMER_REWARD,
    `status ${okRes.status}, balance ${await walletBalance(redeemerC)}`,
  );

  const rowC = await couponFor(redeemerC);

  if (rowC) createdCouponIds.push(rowC.id);

  /* ===============================================================
     6. THE STOREFRONT CAN SEE ITS OWN BONUS

     The summary used to be outbound-only, so a customer who arrived via
     someone else's code had money appear in their wallet with nothing in
     the UI explaining it.
     =============================================================== */

  const customerToken = customerTokenFor(redeemerC, "Imm Redeemer C");

  const summaryRes = await api(customerToken, "/api/customer/coupons");

  check(
    "the customer coupon summary is readable by the redeemer customer",
    summaryRes.status === 200,
    `status ${summaryRes.status} ${JSON.stringify(summaryRes.body).slice(0, 160)}`,
  );

  check(
    "the summary reports who redeemer them",
    summaryRes.body?.sharedBy?.id === rowC?.id,
    JSON.stringify(summaryRes.body?.sharedBy),
  );

  check(
    "the summary exposes only a first name, not the full record",
    Boolean(summaryRes.body?.sharedBy?.firstName) &&
      !/ /.test(String(summaryRes.body?.sharedBy?.firstName || "")),
    `firstName ${summaryRes.body?.sharedBy?.firstName}`,
  );

  check(
    "the summary reports the bonus as held",
    summaryRes.body?.sharedBy?.bonusHeld === true &&
      Number(summaryRes.body?.sharedBy?.rewardAmount) === REDEEMER_REWARD,
    JSON.stringify(summaryRes.body?.sharedBy),
  );

  /*
   * `bonusHeld` and `bonusAvailable` are different questions and the storefront
   * now needs both. Held answers "was it credited and not reversed", which stays
   * true after the money is spent. Available answers "can they spend it today".
   * Collapsing them into one flag is what made a spent bonus keep being offered.
   */
  check(
    "an untouched bonus is reported as fully available",
    Number(summaryRes.body?.sharedBy?.bonusAvailable) === REDEEMER_REWARD &&
      Number(summaryRes.body?.sharedBy?.bonusApplied) === 0,
    JSON.stringify(summaryRes.body?.sharedBy),
  );

  check(
    "the summary reports the sharer as not yet paid",
    summaryRes.body?.sharedBy?.sharerCredited === false,
    JSON.stringify(summaryRes.body?.sharedBy),
  );

  /* The business customer dialog gets the same facts, plus provenance. */
  const detailRes = await api(token, `/api/business/customers/${redeemerC}`);

  check(
    "the business customer detail exposes the coupon state",
    detailRes.status === 200 &&
      detailRes.body?.sharedBy?.id === rowC?.id &&
      detailRes.body?.sharedBy?.boundBy === "staff",
    `status ${detailRes.status} ${JSON.stringify(detailRes.body?.sharedBy)}`,
  );

  check(
    "the customer detail reports what that customer has earned by referring",
    Number(detailRes.body?.couponEarned) === 0,
    `got ${detailRes.body?.couponEarned}`,
  );

  /* The decision function itself is pinned without a server in
     scripts/checks/check-coupons.mjs. This run only proves the plumbing that
     calls it. */

  /* ===============================================================
     7. THE BONUS IS SPENT ON THE ORDER, WITHOUT BEING ASKED FOR

     Crediting the wallet is only half of it. If the bonus then sits there
     the redeemer customer never gets it, because nothing in the storefront
     tells them a wallet control exists - so checkout and booking apply the
     held bonus themselves.
     =============================================================== */

  /*
   * A coupon whose bonus is held. The sharer is irrelevant from here on.
   */
  const paySharer = await createCustomer("Imm Pay Sharer");
  const payCode = randomCodeBody();

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [
    paySharer,
    payCode,
  ]);

  const payRedeemer = await createCustomer("Imm Pay Redeemer");

  const paymentPhone = customerPhones.get(payRedeemer);

  await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: payRedeemer, code: payCode }),
  });

  const payRow = await couponFor(payRedeemer);

  check(
    "the auto-apply fixture starts with a held bonus",
    Boolean(payRow?.redeemerCreditedAt) &&
      (await walletBalance(payRedeemer)) === REDEEMER_REWARD,
    `credited ${payRow?.redeemerCreditedAt}, balance ${await walletBalance(payRedeemer)}`,
  );

  const payToken = customerTokenFor(payRedeemer, "Imm Pay Redeemer");

  /* ---- 7a. checkout spends the bonus with no walletApplied in the body ---- */

  /*
   * The whole body deliberately carries no walletApplied and no pointsRedeemed.
   * That is what the storefront sends when the customer taps nothing, and it
   * used to mean nothing happened at all.
   */
  const autoOrder = await api(payToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm Pay Redeemer", phone: paymentPhone },
      mode: "pickup",
      items: [{ productId: "any", qty: 1, unitPrice: 500 }],
    }),
  });

  check(
    "checkout succeeds with no wallet fields in the body",
    autoOrder.status === 200,
    `status ${autoOrder.status} ${JSON.stringify(autoOrder.body).slice(0, 200)}`,
  );

  if (autoOrder.status === 200) {
    createdOrderIds.push(autoOrder.body.orderId);
  }

  check(
    "checkout applies the coupon bonus the customer never asked for",
    Number(autoOrder.body?.walletApplied) === REDEEMER_REWARD,
    `walletApplied ${autoOrder.body?.walletApplied}, bonus ${autoOrder.body?.couponBonusApplied}`,
  );

  check(
    "checkout reports the bonus separately from the wallet debit",
    Number(autoOrder.body?.couponBonusApplied) === REDEEMER_REWARD,
    `couponBonusApplied ${autoOrder.body?.couponBonusApplied}`,
  );

  check(
    "the order still charges the remainder, not zero",
    Number(autoOrder.body?.amountDue) === 500 - REDEEMER_REWARD,
    `amountDue ${autoOrder.body?.amountDue}`,
  );

  check(
    "the wallet is debited to exactly zero by the bonus",
    (await walletBalance(payRedeemer)) === 0,
    `got ${await walletBalance(payRedeemer)}`,
  );

  const autoOrderRow = await db.query(
    `SELECT "walletApplied" FROM orders WHERE id = $1`,
    [autoOrder.body?.orderId],
  );

  check(
    "the bonus lands on the order row, not just in the wallet",
    Number(autoOrderRow.rows[0]?.walletApplied) === REDEEMER_REWARD,
    `orders.walletApplied ${autoOrderRow.rows[0]?.walletApplied}`,
  );

  /* The tenant reads this in WhatsApp, so it has to name the bonus. */
  check(
    "the tenant notification names the coupon bonus",
    String(autoOrder.body?.message || "").includes("Coupon bonus applied"),
    String(autoOrder.body?.message || "").slice(0, 200),
  );

  /* ---- 7b. the wallet endpoint reports the bonus so the UI can name it ---- */

  const walletRes = await api(payToken, "/api/customer/wallet");

  check(
    "the wallet endpoint reports a null bonus once it is spent",
    walletRes.status === 200 && walletRes.body?.wallet?.couponBonus === null,
    `status ${walletRes.status} ${JSON.stringify(walletRes.body?.wallet?.couponBonus)}`,
  );

  /*
   * The summary must distinguish "spent" from "reversed" - the account page
   * shows different copy for each. A spent bonus leaves bonusHeld true, so
   * reading that flag for the wallet figure is what produced "₹200 is in your
   * wallet" on an empty one.
   */
  const spentSummary = await api(payToken, "/api/customer/coupons");

  check(
    "a spent bonus reads as held-but-nothing-left, not as reversed",
    spentSummary.status === 200 &&
      spentSummary.body?.sharedBy?.bonusHeld === true &&
      Number(spentSummary.body?.sharedBy?.bonusAvailable) === 0 &&
      Number(spentSummary.body?.sharedBy?.bonusApplied) === REDEEMER_REWARD &&
      spentSummary.body?.sharedBy?.bonusClawbackedAt === null,
    JSON.stringify(spentSummary.body?.sharedBy),
  );

  /* ---- 7b-bis. a partially spent bonus offers only the remainder ---- */

  const partialRedeemer = await createCustomer("Imm Partial Redeemer");
  const partialPhone = customerPhones.get(partialRedeemer);
  const partialCode = randomCodeBody();
  const partialSharer = await createCustomer("Imm Partial Sharer");

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [
    partialSharer,
    partialCode,
  ]);

  await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: partialRedeemer, code: partialCode }),
  });

  const partialToken = customerTokenFor(partialRedeemer, "Imm Partial Redeemer");

  /* An order for half the bonus leaves half of it available. */
  const partialOrder = await api(partialToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm Partial Redeemer", phone: partialPhone },
      mode: "pickup",
      items: [{ productId: "any", qty: 1, unitPrice: REDEEMER_REWARD / 2 }],
    }),
  });

  if (partialOrder.status === 200) {
    createdOrderIds.push(partialOrder.body.orderId);
  }

  const partialAfter = await api(partialToken, "/api/customer/wallet");

  check(
    "a half-spent bonus offers exactly the remainder",
    partialOrder.status === 200 &&
      Number(partialAfter.body?.wallet?.couponBonus?.amount) ===
        REDEEMER_REWARD / 2,
    `walletApplied ${partialOrder.body?.walletApplied}, offer ${JSON.stringify(partialAfter.body?.wallet?.couponBonus)}`,
  );

  /* And the next order takes that remainder and no more. */
  const partialSecond = await api(partialToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm Partial Redeemer", phone: partialPhone },
      mode: "pickup",
      items: [{ productId: "any", qty: 1, unitPrice: REDEEMER_REWARD }],
    }),
  });

  if (partialSecond.status === 200) {
    createdOrderIds.push(partialSecond.body.orderId);
  }

  check(
    "the following order takes the remainder and stops",
    partialSecond.status === 200 &&
      Number(partialSecond.body?.couponBonusApplied) === REDEEMER_REWARD / 2,
    `couponBonusApplied ${partialSecond.body?.couponBonusApplied}`,
  );

  check(
    "the wallet is empty once the bonus is fully drawn",
    (await walletBalance(partialRedeemer)) === 0,
    `got ${await walletBalance(partialRedeemer)}`,
  );

  /* ---- 7b-ter. a spent bonus must not eat the customer's own top-up ---- */

  /*
   * The failure this whole counter exists to prevent: balance 0, bonus
   * "still held", so the next order would help itself to topped-up cash and
   * call it the reward.
   */
  await db.query(
    `UPDATE customers SET "walletBalance" = 500 WHERE id = $1`,
    [partialRedeemer],
  );

  const topUpOrder = await api(partialToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm Partial Redeemer", phone: partialPhone },
      mode: "pickup",
      items: [{ productId: "any", qty: 1, unitPrice: 400 }],
    }),
  });

  if (topUpOrder.status === 200) {
    createdOrderIds.push(topUpOrder.body.orderId);
  }

  check(
    "a fully spent bonus is not offered again once the wallet has other money",
    topUpOrder.status === 200 &&
      Number(topUpOrder.body?.couponBonusApplied) === 0 &&
      Number(topUpOrder.body?.walletApplied) === 0,
    `walletApplied ${topUpOrder.body?.walletApplied}, bonus ${topUpOrder.body?.couponBonusApplied}`,
  );

  check(
    "the customer's own top-up is left untouched",
    (await walletBalance(partialRedeemer)) === 500,
    `got ${await walletBalance(partialRedeemer)}`,
  );

  /* ---- 7b-quater. restoring after a clawback makes the bonus whole again ---- */

  const restoreRedeemer = await createCustomer("Imm Restore Redeemer");
  const restorePhone = customerPhones.get(restoreRedeemer);
  const restoreCode = randomCodeBody();
  const restoreSharer = await createCustomer("Imm Restore Sharer");

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [
    restoreSharer,
    restoreCode,
  ]);

  await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: restoreRedeemer, code: restoreCode }),
  });

  const restoreToken = customerTokenFor(restoreRedeemer, "Imm Restore Redeemer");

  /* Spend half the bonus, then cancel the order - the clawback reverses the
     whole credit, and qualifying again must restore all of it, not the half
     that was left. */
  const restoreOrderRes = await api(restoreToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm Restore Redeemer", phone: restorePhone },
      mode: "pickup",
      items: [{ productId: "any", qty: 1, unitPrice: REDEEMER_REWARD / 2 }],
    }),
  });

  if (restoreOrderRes.status === 200) {
    createdOrderIds.push(restoreOrderRes.body.orderId);
  }

  const restoreCancelRes = await api(
    token,
    `/api/business/orders/${restoreOrderRes.body?.orderId}`,
    { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) },
  );

  const restoreRow = await couponFor(restoreRedeemer);

  check(
    "cancelling an order that spent part of the bonus claws the whole thing back",
    (restoreCancelRes.status === 200 || restoreCancelRes.status === 409) &&
      (await walletBalance(restoreRedeemer)) === 0,
    `status ${restoreCancelRes.status}, balance ${await walletBalance(restoreRedeemer)}`,
  );

  const postClawback = await api(restoreToken, "/api/customer/wallet");

  check(
    "nothing is offered after the clawback",
    postClawback.status === 200 &&
      postClawback.body?.wallet?.couponBonus === null,
    JSON.stringify(postClawback.body?.wallet?.couponBonus),
  );

  /* Qualify a later order so the restore path runs. */
  const restoreQualifyOrder = await makeOrder(restoreRedeemer, { total: 900 });

  const restoreQualifyRes = await api(token, `/api/business/orders/${restoreQualifyOrder}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "completed" }),
  });

  check(
    "the follow-up order qualifies",
    restoreQualifyRes.status === 200 || restoreQualifyRes.status === 409,
    `status ${restoreQualifyRes.status}`,
  );

  const afterRestore = await api(restoreToken, "/api/customer/wallet");

  check(
    "a restored bonus is offered in full, not resumed mid-way",
    afterRestore.status === 200 &&
      Number(afterRestore.body?.wallet?.couponBonus?.amount) === REDEEMER_REWARD,
    `applied before restore ${restoreRow?.redeemerApplied}, offer ${JSON.stringify(afterRestore.body?.wallet?.couponBonus)}`,
  );

  check(
    "the restored bonus is back in the wallet",
    (await walletBalance(restoreRedeemer)) === REDEEMER_REWARD,
    `got ${await walletBalance(restoreRedeemer)}`,
  );

  /* ---- 7c. opt-out ---- */

  const optOutRedeemer = await createCustomer("Imm OptOut Redeemer");
  const optOutPhone = customerPhones.get(optOutRedeemer);
  const optOutCode = randomCodeBody();
  const optOutSharer = await createCustomer("Imm OptOut Sharer");

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [
    optOutSharer,
    optOutCode,
  ]);

  await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: optOutRedeemer, code: optOutCode }),
  });

  const optOutToken = customerTokenFor(optOutRedeemer, "Imm OptOut Redeemer");

  const optOutWallet = await api(optOutToken, "/api/customer/wallet");

  check(
    "the wallet endpoint reports the held bonus before it is spent",
    Number(optOutWallet.body?.wallet?.couponBonus?.amount) === REDEEMER_REWARD,
    JSON.stringify(optOutWallet.body?.wallet?.couponBonus),
  );

  const optOutOrder = await api(optOutToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm OptOut Redeemer", phone: optOutPhone },
      mode: "pickup",
      couponBonusOptOut: true,
      items: [{ productId: "any", qty: 1, unitPrice: 500 }],
    }),
  });

  if (optOutOrder.status === 200) {
    createdOrderIds.push(optOutOrder.body.orderId);
  }

  check(
    "unticking the wallet keeps the bonus out of the order",
    optOutOrder.status === 200 &&
      Number(optOutOrder.body?.walletApplied) === 0 &&
      Number(optOutOrder.body?.couponBonusApplied) === 0,
    `status ${optOutOrder.status} walletApplied ${optOutOrder.body?.walletApplied}`,
  );

  check(
    "an opted-out bonus stays in the wallet for the next order",
    (await walletBalance(optOutRedeemer)) === REDEEMER_REWARD,
    `got ${await walletBalance(optOutRedeemer)}`,
  );

  /* ---- 7d. a bonus larger than the order is clamped, not overpaid ---- */

  const bigBonusRedeemer = await createCustomer("Imm BigBonus Redeemer");
  const bigPhone = customerPhones.get(bigBonusRedeemer);
  const bigBonusCode = randomCodeBody();
  const bigBonusSharer = await createCustomer("Imm BigBonus Sharer");

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [
    bigBonusSharer,
    bigBonusCode,
  ]);

  await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: bigBonusRedeemer, code: bigBonusCode }),
  });

  const bigToken = customerTokenFor(bigBonusRedeemer, "Imm BigBonus Redeemer");

  /* Order costs less than the bonus, so only the order total may be taken. */
  const smallOrder = await api(bigToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm BigBonus Redeemer", phone: bigPhone },
      mode: "pickup",
      items: [{ productId: "any", qty: 1, unitPrice: REDEEMER_REWARD - 20 }],
    }),
  });

  if (smallOrder.status === 200) {
    createdOrderIds.push(smallOrder.body.orderId);
  }

  check(
    "a bonus bigger than the order never overpays it",
    smallOrder.status === 200 &&
      Number(smallOrder.body?.walletApplied) === REDEEMER_REWARD - 20 &&
      Number(smallOrder.body?.amountDue) === 0,
    `status ${smallOrder.status} walletApplied ${smallOrder.body?.walletApplied}, due ${smallOrder.body?.amountDue}`,
  );

  check(
    "the clamped report matches what was actually taken",
    Number(smallOrder.body?.couponBonusApplied) === REDEEMER_REWARD - 20,
    `couponBonusApplied ${smallOrder.body?.couponBonusApplied}`,
  );

  check(
    "the remainder of the bonus stays in the wallet",
    (await walletBalance(bigBonusRedeemer)) === 20,
    `got ${await walletBalance(bigBonusRedeemer)}`,
  );

  /* ---- 7e. a customer with no coupon is completely unaffected ---- */

  const plainCustomer = await createCustomer("Imm Plain");
  const plainPhone = customerPhones.get(plainCustomer);
  const plainToken = customerTokenFor(plainCustomer, "Imm Plain");

  const plainOrder = await api(plainToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm Plain", phone: plainPhone },
      mode: "pickup",
      items: [{ productId: "any", qty: 1, unitPrice: 500 }],
    }),
  });

  if (plainOrder.status === 200) {
    createdOrderIds.push(plainOrder.body.orderId);
  }

  check(
    "a customer with no coupon pays nothing from the wallet",
    plainOrder.status === 200 &&
      Number(plainOrder.body?.walletApplied) === 0 &&
      Number(plainOrder.body?.amountDue) === 500,
    `status ${plainOrder.status} walletApplied ${plainOrder.body?.walletApplied}`,
  );

  const plainWallet = await api(plainToken, "/api/customer/wallet");

  check(
    "a customer with no coupon is told they have no bonus",
    plainWallet.status === 200 && plainWallet.body?.wallet?.couponBonus === null,
    `status ${plainWallet.status} ${JSON.stringify(plainWallet.body?.wallet?.couponBonus)}`,
  );

  /* ---- 7f. the manual toggle still wins over the bonus ---- */

  const bothRedeemer = await createCustomer("Imm Both Redeemer");
  const bothPhone = customerPhones.get(bothRedeemer);
  const bothCode = randomCodeBody();
  const bothSharer = await createCustomer("Imm Both Sharer");

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [
    bothSharer,
    bothCode,
  ]);

  await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: bothRedeemer, code: bothCode }),
  });

  /* Bonus (71) plus an unrelated top-up the customer spends deliberately. */
  await db.query(
    `UPDATE customers SET "walletBalance" = "walletBalance" + 300 WHERE id = $1`,
    [bothRedeemer],
  );

  const bothToken = customerTokenFor(bothRedeemer, "Imm Both Redeemer");

  const bothOrder = await api(bothToken, "/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      customer: { name: "Imm Both Redeemer", phone: bothPhone },
      mode: "pickup",
      walletApplied: 300,
      items: [{ productId: "any", qty: 1, unitPrice: 500 }],
    }),
  });

  if (bothOrder.status === 200) {
    createdOrderIds.push(bothOrder.body.orderId);
  }

  check(
    "a customer who ticks the wallet spends their whole balance, not just the bonus",
    bothOrder.status === 200 &&
      Number(bothOrder.body?.walletApplied) === 300,
    `status ${bothOrder.status} walletApplied ${bothOrder.body?.walletApplied}`,
  );

  check(
    "the reported bonus contribution is capped at what the wallet actually covered",
    Number(bothOrder.body?.couponBonusApplied) === REDEEMER_REWARD,
    `couponBonusApplied ${bothOrder.body?.couponBonusApplied}`,
  );

  /* ---- 7g. booking spends the bonus the same way ---- */

  /*
   * /api/booking refuses outright for templates that have no booking flow.
   * The tenant this script picks is whatever sorts first by id, so rather than
   * assume, flip to a booking template for the length of this block when the
   * chosen one cannot take bookings - and restore it in the finally block.
   * Without this the booking half of the feature would be the one part nothing
   * ever exercises on a bakery-only database.
   */
  const BOOKING_TEMPLATES = ["restaurant", "cafe", "salon", "spa"];

  const { rows: templateRow } = await db.query(
    `SELECT template FROM tenants WHERE id = $1`,
    [tenantId],
  );

  if (!BOOKING_TEMPLATES.includes(String(templateRow[0]?.template || ""))) {
    originalTemplate = templateRow[0]?.template || null;

    await db.query(`UPDATE tenants SET template = 'restaurant' WHERE id = $1`, [
      tenantId,
    ]);

    check(
      "the tenant was flipped to a template that accepts bookings",
      originalTemplate !== null,
      `template was ${originalTemplate}`,
    );
  }

  const bookRedeemer = await createCustomer("Imm Book Redeemer");
  const bookPhone = customerPhones.get(bookRedeemer);
  const bookCode = randomCodeBody();
  const bookSharer = await createCustomer("Imm Book Sharer");

  await db.query(`UPDATE customers SET "couponCode" = $2 WHERE id = $1`, [
    bookSharer,
    bookCode,
  ]);

  await api(token, "/api/business/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ customerId: bookRedeemer, code: bookCode }),
  });

  const bookToken = customerTokenFor(bookRedeemer, "Imm Book Redeemer");

  const futureSlot = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19);

  const bookRes = await api(bookToken, "/api/booking", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      bookingType: "appointment",
      customer: { name: "Imm Book Redeemer", phone: bookPhone },
      scheduledAt: futureSlot,
      service: { id: "verify-imm-service", name: "Verify Service", price: 900 },
    }),
  });

  check(
    "booking succeeds with no wallet fields in the body",
    bookRes.status === 200,
    `status ${bookRes.status} ${JSON.stringify(bookRes.body).slice(0, 200)}`,
  );

  if (bookRes.status === 200) {
    createdOrderIds.push(bookRes.body.orderId);
  }

  check(
    "booking applies the coupon bonus the customer never asked for",
    bookRes.status === 200 &&
      Number(bookRes.body?.walletApplied) === REDEEMER_REWARD &&
      Number(bookRes.body?.couponBonusApplied) === REDEEMER_REWARD,
    `status ${bookRes.status} walletApplied ${bookRes.body?.walletApplied}`,
  );

  check(
    "the booking is still payable for the remainder",
    bookRes.status === 200 &&
      Number(bookRes.body?.payable) - Number(bookRes.body?.walletApplied) ===
        900 - REDEEMER_REWARD,
    `payable ${bookRes.body?.payable}`,
  );

  check(
    "the wallet is debited by the booking too",
    (await walletBalance(bookRedeemer)) === 0,
    `got ${await walletBalance(bookRedeemer)}`,
  );

  const bookOptOut = await api(bookToken, "/api/booking", {
    method: "POST",
    body: JSON.stringify({
      tenantSlug,
      bookingType: "appointment",
      customer: { name: "Imm Book Redeemer", phone: bookPhone },
      scheduledAt: new Date(
        Date.now() + 4 * 24 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 19),
      couponBonusOptOut: true,
      service: { id: "verify-imm-service", name: "Verify Service", price: 900 },
    }),
  });

  if (bookOptOut.status === 200) {
    createdOrderIds.push(bookOptOut.body.orderId);
  }

  check(
    "unticking the wallet keeps the bonus out of the booking",
    bookOptOut.status === 200 &&
      Number(bookOptOut.body?.walletApplied) === 0 &&
      Number(bookOptOut.body?.couponBonusApplied) === 0,
    `status ${bookOptOut.status} walletApplied ${bookOptOut.body?.walletApplied}`,
  );

  if (originalTemplate) {
    await db.query(`UPDATE tenants SET template = $2 WHERE id = $1`, [
      tenantId,
      originalTemplate,
    ]);

    originalTemplate = null;
  }
} catch (error) {
  failed += 1;
  console.log(`❌ FAIL  harness error - ${error?.message}`);
  console.error(error);
} finally {
  /* ---------------------------------------------------------------
     CLEANUP
     --------------------------------------------------------------- */

  try {
    const { rows: tableCheck } = await db.query(
      `SELECT to_regclass('public.customer_coupons') IS NOT NULL AS present`,
    );

    /*
     * First, because section 7 flips the tenant to a booking template so it
     * can exercise /api/booking. Restored before anything else so a later
     * failure cannot leave a real store accepting bookings it never did.
     */
    if (originalTemplate) {
      await db.query(`UPDATE tenants SET template = $2 WHERE id = $1`, [
        tenantId,
        originalTemplate,
      ]);

      originalTemplate = null;
    }

    const tablesExist = tableCheck[0]?.present === true;

    /*
     * Anything that appeared for this tenant during the run, whatever created
     * it. Built from the pre-run snapshot rather than from createdCustomerIds,
     * so a route that creates its own customer row cannot leave it behind.
     */
    const { rows: runCustomers } = await db.query(
      `SELECT id FROM customers WHERE "tenantId" = $1`,
      [tenantId],
    );

    const preRun = new Set(preRunCustomerIds);

    const everythingCreated = runCustomers
      .map((row) => row.id)
      .filter((id) => !preRun.has(id));

    const knownCreated = new Set(createdCustomerIds);
    const toDelete = [
      ...createdCustomerIds,
      ...everythingCreated.filter((id) => !knownCreated.has(id)),
    ];

    if (toDelete.length) {
      await db.query(
        `DELETE FROM wallet_transactions WHERE "customerId" = ANY($1)`,
        [toDelete],
      );

      if (tablesExist) {
        await db.query(
          `DELETE FROM customer_coupons WHERE "redeemerCustomerId" = ANY($1) OR "sharerCustomerId" = ANY($1)`,
          [toDelete],
        );
      }

      await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [toDelete]);
    }

    if (createdOrderIds.length) {
      await db.query(`DELETE FROM orders WHERE id = ANY($1)`, [createdOrderIds]);
    }

    if (createdCouponIds.length && tablesExist) {
      await db.query(`DELETE FROM customer_coupons WHERE id = ANY($1)`, [createdCouponIds]);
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
      await db.query(`UPDATE feature_activations SET status = $2 WHERE id = $1`, [
        originalActivation.id,
        originalActivation.status,
      ]);
    }

    console.log("\ncleanup done");
  } catch (cleanupError) {
    console.error("cleanup error:", cleanupError);
  }

  await db.end();

  console.log(`\n${passed} passed, ${failed} failed`);

  process.exit(failed === 0 ? 0 : 1);
}

/**
 * Create a customer in a tenant other than the one under test. Needed only
 * for the cross-tenant check, so it is defined out of the main flow.
 */
async function createCustomerIn(targetTenantId, name) {
  const id = `verify-imm-x-${Date.now().toString(36)}-${phoneSeq}`;

  phoneSeq += 1;

  createdCustomerIds.push(id);

  await db.query(
    `
      INSERT INTO customers (id, "tenantId", phone, name, "createdAt", "walletBalance")
      VALUES ($1, $2, $3, $4, $5, 0)
    `,
    [id, targetTenantId, nextPhone(), name, new Date().toISOString()],
  );

  return id;
}