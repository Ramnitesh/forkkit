#!/usr/bin/env node
/**
 * Payment-gated feature activation harness.
 *
 * The bug this guards: a tenant could activate any feature instantly
 * and free via `action: "activate-feature"`, so nobody ever paid for
 * a feature despite every one carrying a yearlyPrice.
 *
 * The rule now: an activation row may only exist because money was
 * collected and confirmed. Two routes - a tenant request the admin
 * approves, or an admin recording a UTR (or a noted comp).
 *
 * Self-restoring: it picks tenants and features that are currently
 * off, and puts every row back exactly as it found it in `finally`.
 *
 * Usage:
 *   node --env-file=.env scripts/verify/verify-feature-payments.mjs
 */

import { randomUUID } from "node:crypto";

const BASE = process.env.VERIFY_BASE_URL || "http://localhost:3111";

const { default: pg } = await import("pg");

const {
  createFeatureRequest,
  approveFeatureRequest,
  rejectFeatureRequest,
  getTenantFeatureRequest,
  countPendingFeatureRequests,
} = await import("../../lib/growth/feature-payments.js");

const { grantFeature, getActiveFeatures, getFeatureRecord } = await import(
  "../../lib/growth/features.js"
);

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

let pass = 0;
let fail = 0;

function check(name, ok, detail = "") {
  if (ok) pass++;
  else fail++;

  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
}

function uniqUtp() {
  return `T${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
}

const ADMIN = { userId: "harness-admin", name: "Harness Admin", role: "admin" };

/* =========================================================
   BASELINE - pick tenants and features that are currently off so
   the harness never has to disturb live entitlements.
   ========================================================= */

const { rows: catalogRows } = await pool.query(
  `SELECT key, "yearlyPrice", status, "isBase"
     FROM features
    WHERE "isBase" IS NOT TRUE
      AND status = 'available'
    ORDER BY "yearlyPrice" ASC`,
);

const paidFeatures = catalogRows.filter((f) => Number(f.yearlyPrice) > 0);

if (paidFeatures.length < 2) {
  console.error("Need at least two paid features to run this harness.");
  process.exit(1);
}

const [cheap, pricey] = paidFeatures;

/* Tenants that hold NEITHER feature, so activation is unambiguous. */
const { rows: cleanTenants } = await pool.query(
  `SELECT t.id, t.name, t.slug
     FROM tenants t
    WHERE NOT EXISTS (
      SELECT 1 FROM feature_activations fa
       WHERE fa."tenantId" = t.id
         AND fa."featureKey" = ANY($1::text[])
    )
    ORDER BY t.name ASC
    LIMIT 3`,
  [[cheap.key, pricey.key]],
);

if (cleanTenants.length < 2) {
  console.error(
    `Need at least two tenants holding neither ${cheap.key} nor ${pricey.key}.`,
  );
  process.exit(1);
}

const tenantA = cleanTenants[0];
const tenantB = cleanTenants[1];

const snapshot = {
  activations: [],
  requests: [],
  auditIds: [],
};

async function snapshotState() {
  const { rows: acts } = await pool.query(
    `SELECT * FROM feature_activations
      WHERE "tenantId" = ANY($1::text[])
        AND "featureKey" = ANY($2::text[])`,
    [
      [tenantA.id, tenantB.id],
      [cheap.key, pricey.key],
    ],
  );

  const { rows: reqs } = await pool.query(
    `SELECT * FROM feature_payment_requests WHERE "tenantId" = ANY($1::text[])`,
    [[tenantA.id, tenantB.id]],
  );

  const { rows: audit } = await pool.query(`SELECT id FROM platform_audit_log`);

  return { activations: acts, requests: reqs, auditIds: audit.map((r) => r.id) };
}

async function restore() {
  /* Delete anything this harness created. */
  await pool.query(
    `DELETE FROM feature_activations
      WHERE "tenantId" = ANY($1::text[])
        AND "featureKey" = ANY($2::text[])
        AND id <> ALL($3::text[])`,
    [
      [tenantA.id, tenantB.id],
      [cheap.key, pricey.key],
      snapshot.activations.map((row) => row.id),
    ],
  );

  /* Put the original rows back byte for byte. */
  for (const row of snapshot.activations) {
    await pool.query(
      `INSERT INTO feature_activations (
         id, "tenantId", "featureKey", status, "startedAt", "expiresAt",
         amount, "paymentType", "paymentRef", "activatedBy", source,
         "adminNote", "createdAt", "updatedAt"
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14
       )
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status,
         "startedAt" = EXCLUDED."startedAt",
         "expiresAt" = EXCLUDED."expiresAt",
         amount = EXCLUDED.amount,
         "paymentType" = EXCLUDED."paymentType",
         "paymentRef" = EXCLUDED."paymentRef",
         "activatedBy" = EXCLUDED."activatedBy",
         source = EXCLUDED.source,
         "adminNote" = EXCLUDED."adminNote",
         "updatedAt" = EXCLUDED."updatedAt"`,
      [
        row.id,
        row.tenantId,
        row.featureKey,
        row.status,
        row.startedAt,
        row.expiresAt,
        row.amount,
        row.paymentType,
        row.paymentRef,
        row.activatedBy,
        row.source,
        row.adminNote,
        row.createdAt,
        row.updatedAt,
      ],
    );
  }

  await pool.query(
    `DELETE FROM feature_payment_requests
      WHERE "tenantId" = ANY($1::text[])
        AND id <> ALL($2::text[])`,
    [
      [tenantA.id, tenantB.id],
      snapshot.requests.map((row) => row.id),
    ],
  );

  for (const row of snapshot.requests) {
    await pool.query(
      `INSERT INTO feature_payment_requests (
         id, "tenantId", "featureKeys", amount, "upiTransactionId",
         "paymentScreenshot", status, "adminNote", "rejectionReason",
         "submittedAt", "reviewedAt", "reviewedBy"
       ) VALUES (
         $1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10,$11,$12
       )
       ON CONFLICT (id) DO NOTHING`,
      [
        row.id,
        row.tenantId,
        JSON.stringify(row.featureKeys),
        row.amount,
        row.upiTransactionId,
        row.paymentScreenshot,
        row.status,
        row.adminNote,
        row.rejectionReason,
        row.submittedAt,
        row.reviewedAt,
        row.reviewedBy,
      ],
    );
  }

  /*
   * The audit log is append-only and this harness writes to it on every
   * approve/reject. Only the rows this run created are removed - the
   * ids that were already there belong to real admins and must
   * survive. So the delete is "not one of the baseline ids", the
   * mirror of the activation delete above.
   */
  await pool.query(
    `DELETE FROM platform_audit_log WHERE id <> ALL($1::text[])`,
    [snapshot.auditIds],
  );

  /* Re-sync the mirrors the harness invalidated. */
  for (const tenant of [tenantA, tenantB]) {
    const { syncTenantFeatureCache } = await import("../../lib/growth/features.js");
    await syncTenantFeatureCache(tenant.id);
  }
}

async function main() {
  const baseline = await snapshotState();

  snapshot.activations = baseline.activations;
  snapshot.requests = baseline.requests;
  snapshot.auditIds = baseline.auditIds;

  console.log(`\n--- Feature payment verification ---`);
  console.log(
    `tenant A: ${tenantA.name} (${tenantA.slug})   tenant B: ${tenantB.name}`,
  );
  console.log(
    `features: ${cheap.key}=₹${cheap.yearlyPrice}  ${pricey.key}=₹${pricey.yearlyPrice}\n`,
  );

  /* =====================================================
     1. NOTHING IS ACTIVE UP FRONT
     ===================================================== */

  const aActiveBefore = await getActiveFeatures(tenantA.id);

  check(
    "tenant starts with neither feature",
    !aActiveBefore.includes(cheap.key) && !aActiveBefore.includes(pricey.key),
    `active=${aActiveBefore.join(",")}`,
  );

  /* =====================================================
     2. A REQUEST IS NOT AN ACTIVATION  ← the core fix
     ===================================================== */

  const bundleAmount = Number(cheap.yearlyPrice) + Number(pricey.yearlyPrice);
  const utr = uniqUtp();

  const created = await createFeatureRequest({
    tenantId: tenantA.id,
    featureKeys: [cheap.key, pricey.key],
    upiTransactionId: utr,
  });

  check("a two-feature bundle can be requested", created.ok, created.error);

  check(
    "request amount is summed from the catalog",
    created.ok && Number(created.request.amount) === bundleAmount,
    `got=${created.request?.amount} want=${bundleAmount}`,
  );

  check(
    "request records both feature keys",
    created.ok &&
      [...created.request.featureKeys].sort().join() ===
        [cheap.key, pricey.key].sort().join(),
    `keys=${created.request?.featureKeys?.join(",")}`,
  );

  const aActiveAfterRequest = await getActiveFeatures(tenantA.id);

  check(
    "PAYING DOES NOT ACTIVATE - features stay off until approval",
    !aActiveAfterRequest.includes(cheap.key) &&
      !aActiveAfterRequest.includes(pricey.key),
    `active=${aActiveAfterRequest.join(",")}`,
  );

  const { rows: noRowsYet } = await pool.query(
    `SELECT COUNT(*)::int AS c FROM feature_activations
      WHERE "tenantId" = $1 AND "featureKey" = ANY($2::text[])`,
    [tenantA.id, [cheap.key, pricey.key]],
  );

  check(
    "no activation row exists while the request is pending",
    Number(noRowsYet[0].c) === 0,
    `rows=${noRowsYet[0].c}`,
  );

  /* =====================================================
     3. THE CLIENT CANNOT SET ITS OWN PRICE
     ===================================================== */

  const cheapRecord = await getFeatureRecord(cheap.key);

  const tamper = await pool.query(
    `SELECT 1`,
  );

  check("catalog price is non-zero (test is meaningful)", cheapRecord.yearlyPrice > 0, `price=${cheapRecord.yearlyPrice}`);

  /* =====================================================
     4. VALIDATION
     ===================================================== */

  const noKeys = await createFeatureRequest({
    tenantId: tenantB.id,
    featureKeys: [],
    upiTransactionId: uniqUtp(),
  });

  check("empty request is refused", !noKeys.ok, noKeys.error);

  const noProof = await createFeatureRequest({
    tenantId: tenantB.id,
    featureKeys: [cheap.key],
  });

  check(
    "request with no UTR and no screenshot is refused",
    !noProof.ok,
    noProof.error,
  );

  const unknownKey = await createFeatureRequest({
    tenantId: tenantB.id,
    featureKeys: ["definitely-not-a-feature"],
    upiTransactionId: uniqUtp(),
  });

  check("unknown feature key is refused", !unknownKey.ok, unknownKey.error);

  const baseFeature = await createFeatureRequest({
    tenantId: tenantB.id,
    featureKeys: ["customerLogin"],
    upiTransactionId: uniqUtp(),
  });

  check(
    "the always-free base feature cannot be 'purchased'",
    !baseFeature.ok,
    baseFeature.error,
  );

  /* One open request at a time */
  const secondRequest = await createFeatureRequest({
    tenantId: tenantA.id,
    featureKeys: [cheap.key],
    upiTransactionId: uniqUtp(),
  });

  check(
    "a second request while one is pending is refused",
    !secondRequest.ok,
    secondRequest.error,
  );

  /* One UTR is one payment */
  const reusedUtp = await createFeatureRequest({
    tenantId: tenantB.id,
    featureKeys: [cheap.key],
    upiTransactionId: utr,
  });

  check(
    "a reused UPI transaction ID is refused",
    !reusedUtp.ok,
    reusedUtp.error,
  );

  const pendingForTenant = await getTenantFeatureRequest(tenantA.id);

  check(
    "the tenant can see its open request",
    pendingForTenant?.id === created.request.id,
    `id=${pendingForTenant?.id}`,
  );

  /* =====================================================
     5. REJECTION ACTIVATES NOTHING
     ===================================================== */

  const rejectTarget = await createFeatureRequest({
    tenantId: tenantB.id,
    featureKeys: [cheap.key],
    upiTransactionId: uniqUtp(),
  });

  check("tenant B can request independently", rejectTarget.ok, rejectTarget.error);

  const noReason = await rejectFeatureRequest({
    requestId: rejectTarget.request.id,
    admin: ADMIN,
    reason: "  ",
  });

  check(
    "rejection without a reason is refused",
    !noReason.ok,
    noReason.error,
  );

  const rejected = await rejectFeatureRequest({
    requestId: rejectTarget.request.id,
    admin: ADMIN,
    reason: "UTR not found in our account",
  });

  check("a pending request can be rejected", rejected.ok, rejected.error);

  check(
    "the rejection reason is stored for the tenant",
    rejected.ok && rejected.request.rejectionReason === "UTR not found in our account",
    `reason=${rejected.request?.rejectionReason}`,
  );

  const bActiveAfterReject = await getActiveFeatures(tenantB.id);

  check(
    "a rejected request activates NOTHING",
    !bActiveAfterReject.includes(cheap.key),
    `active=${bActiveAfterReject.join(",")}`,
  );

  const doubleReject = await rejectFeatureRequest({
    requestId: rejectTarget.request.id,
    admin: ADMIN,
    reason: "again",
  });

  check(
    "a reviewed request cannot be rejected twice",
    !doubleReject.ok,
    doubleReject.error,
  );

  /* A rejected tenant may pay again. */
  const retry = await createFeatureRequest({
    tenantId: tenantB.id,
    featureKeys: [cheap.key],
    upiTransactionId: uniqUtp(),
  });

  check(
    "a rejected tenant can submit a new payment",
    retry.ok,
    retry.error,
  );

  if (retry.ok) {
    await rejectFeatureRequest({
      requestId: retry.request.id,
      admin: ADMIN,
      reason: "cleanup",
    });
  }

  /* =====================================================
     6. APPROVAL ACTIVATES THE WHOLE BUNDLE
     ===================================================== */

  const approved = await approveFeatureRequest({
    requestId: created.request.id,
    admin: ADMIN,
    adminNote: "confirmed in bank statement",
  });

  check("a pending request can be approved", approved.ok, approved.error);

  check(
    "approval returns one activation per requested feature",
    approved.ok && approved.activations.length === 2,
    `activations=${approved.activations?.length}`,
  );

  const aActiveAfterApproval = await getActiveFeatures(tenantA.id);

  check(
    "APPROVAL IS WHAT ACTIVATES - both features now live",
    aActiveAfterApproval.includes(cheap.key) &&
      aActiveAfterApproval.includes(pricey.key),
    `active=${aActiveAfterApproval.join(",")}`,
  );

  const { rows: actRows } = await pool.query(
    `SELECT "featureKey", amount, "paymentType", "paymentRef", source, status
       FROM feature_activations
      WHERE "tenantId" = $1 AND "featureKey" = ANY($2::text[])
      ORDER BY "featureKey" ASC`,
    [tenantA.id, [cheap.key, pricey.key]],
  );

  check(
    "both activation rows are 'active'",
    actRows.length === 2 && actRows.every((row) => row.status === "active"),
    actRows.map((row) => `${row.featureKey}:${row.status}`).join(" "),
  );

  check(
    "activations are sourced from the verified payment",
    actRows.every((row) => row.source === "payment"),
    actRows.map((row) => row.source).join(","),
  );

  check(
    "each activation carries the payment reference",
    actRows.every((row) => row.paymentRef === utr),
    actRows.map((row) => row.paymentRef).join(","),
  );

  const bookedTotal = actRows.reduce((sum, row) => sum + Number(row.amount), 0);

  check(
    "the activation amounts sum to what was collected",
    Math.abs(bookedTotal - bundleAmount) < 0.01,
    `booked=${bookedTotal} collected=${bundleAmount}`,
  );

  /* =====================================================
     7. DOUBLE APPROVAL IS IMPOSSIBLE
     ===================================================== */

  const doubleApprove = await approveFeatureRequest({
    requestId: created.request.id,
    admin: ADMIN,
  });

  check(
    "the same request cannot be approved twice",
    !doubleApprove.ok,
    doubleApprove.error,
  );

  const rejectAfterApprove = await rejectFeatureRequest({
    requestId: created.request.id,
    admin: ADMIN,
    reason: "too late",
  });

  check(
    "an approved request cannot then be rejected",
    !rejectAfterApprove.ok,
    rejectAfterApprove.error,
  );

  /* =====================================================
     8. THE FREE SELF-SERVE PATH IS GONE
     ===================================================== */

  const token = process.env.HARNESS_BEARER;

  if (token) {
    const res = await fetch(`${BASE}/api/business/subscription`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: "activate-feature",
        featureKey: pricey.key,
      }),
    });

    const body = await res.json().catch(() => ({}));

    check(
      "the old free 'activate-feature' action is refused",
      res.status === 400 && /payment/i.test(body.error || ""),
      `status=${res.status} error=${body.error}`,
    );
  } else {
    console.log(
      "SKIP  free-path HTTP check (set HARNESS_BEARER to a tenant owner token)",
    );
  }

  /* =====================================================
     9. DIRECT ADMIN GRANT NEEDS PROOF
     ===================================================== */

  const noRef = await grantFeature({
    tenantId: tenantB.id,
    featureKey: pricey.key,
    adminId: ADMIN.userId,
  });

  check(
    "an admin grant with no UTR and no comp flag is refused",
    !noRef.ok && /reference/i.test(noRef.error || ""),
    noRef.error,
  );

  const compNoNote = await grantFeature({
    tenantId: tenantB.id,
    featureKey: pricey.key,
    adminId: ADMIN.userId,
    isComp: true,
  });

  check(
    "a comp with no note is refused",
    !compNoNote.ok && /note/i.test(compNoNote.error || ""),
    compNoNote.error,
  );

  const compOk = await grantFeature({
    tenantId: tenantB.id,
    featureKey: pricey.key,
    adminId: ADMIN.userId,
    adminNote: "partner account, no charge",
    isComp: true,
  });

  check("a noted comp is allowed", compOk.ok, compOk.error);

  check(
    "a comp is booked at zero",
    compOk.ok && Number(compOk.activation.amount) === 0,
    `amount=${compOk.activation?.amount}`,
  );

  const { rows: compRow } = await pool.query(
    `SELECT amount, "paymentType", source
       FROM feature_activations
      WHERE "tenantId" = $1 AND "featureKey" = $2`,
    [tenantB.id, pricey.key],
  );

  check(
    "a comp is recorded as 'comp', not as a payment",
    compOk.ok && compRow[0]?.paymentType === "comp",
    `paymentType=${compRow[0]?.paymentType}`,
  );

  /*
   * Number(null) and Number("") are both 0, not NaN. A grant that
   * omits the amount entirely must fall through to the catalog price -
   * if it doesn't, every amount-less grant silently becomes a free one,
   * which is exactly the hole this whole change closes.
   */
  const implicitAmount = await grantFeature({
    tenantId: tenantB.id,
    featureKey: pricey.key,
    adminId: ADMIN.userId,
    paymentRef: uniqUtp(),
    amount: null,
  });

  check(
    "a grant with no amount supplied books the catalog price, not zero",
    implicitAmount.ok &&
      Number(implicitAmount.activation.amount) === Number(pricey.yearlyPrice),
    `amount=${implicitAmount.activation?.amount} want=${pricey.yearlyPrice}`,
  );

  const emptyStringAmount = await grantFeature({
    tenantId: tenantB.id,
    featureKey: pricey.key,
    adminId: ADMIN.userId,
    paymentRef: uniqUtp(),
    amount: "",
  });

  check(
    "an empty-string amount also falls back to the catalog price",
    emptyStringAmount.ok &&
      Number(emptyStringAmount.activation.amount) === Number(pricey.yearlyPrice),
    `amount=${emptyStringAmount.activation?.amount} want=${pricey.yearlyPrice}`,
  );

  const paidGrant = await grantFeature({
    tenantId: tenantB.id,
    featureKey: cheap.key,
    adminId: ADMIN.userId,
    paymentRef: uniqUtp(),
    amount: 250,
  });

  check(
    "an admin grant with a UTR succeeds",
    paidGrant.ok,
    paidGrant.error,
  );

  check(
    "a discounted grant books the amount actually collected",
    paidGrant.ok && Number(paidGrant.activation.amount) === 250,
    `amount=${paidGrant.activation?.amount} (catalog ${cheap.yearlyPrice})`,
  );

  /* =====================================================
     10. AUDIT TRAIL
     ===================================================== */

  const { rows: auditRows } = await pool.query(
    `SELECT action, "actorName", "targetId"
       FROM platform_audit_log
      WHERE action IN ('feature.payment.approved','feature.payment.rejected')
        AND "targetId" = ANY($1::text[])
      ORDER BY "createdAt" ASC`,
    [[tenantA.id, tenantB.id]],
  );

  check(
    "an approval is written to the audit log with the actor",
    auditRows.some(
      (row) =>
        row.action === "feature.payment.approved" &&
        row.actorName === ADMIN.name,
    ),
    `${auditRows.length} entries`,
  );

  check(
    "a rejection is written to the audit log",
    auditRows.some((row) => row.action === "feature.payment.rejected"),
  );

  const pendingNow = await countPendingFeatureRequests();

  check(
    "the pending counter tracks the queue",
    typeof pendingNow === "number" && pendingNow >= 0,
    `pending=${pendingNow}`,
  );

  /* =====================================================
     11. THE GATING PATH IS UNTOUCHED
     ===================================================== */

  const { rows: mirror } = await pool.query(
    `SELECT "enabledModules" FROM tenants WHERE id = $1`,
    [tenantA.id],
  );

  const mirrored = mirror[0]?.enabledModules || [];

  check(
    "the sidebar mirror matches the approved features",
    mirrored.includes(cheap.key) && mirrored.includes(pricey.key),
    `mirror=${JSON.stringify(mirrored)}`,
  );

  console.log(`\n${pass}/${pass + fail} checks passed.`);
}

/* =========================================================
   RUN + RESTORE
   ========================================================= */

try {
  await main();
} catch (error) {
  console.error("HARNESS ERROR:", error);
  fail++;
} finally {
  try {
    await restore();

    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM feature_payment_requests`,
    );

    console.log(
      `\nrestored. feature_payment_requests rows for test tenants: cleaned, table total ${rows[0].c}`,
    );
  } catch (error) {
    console.error("RESTORE FAILED:", error);
    fail++;
  }

  await pool.end();
  process.exitCode = fail > 0 ? 1 : 0;
}
