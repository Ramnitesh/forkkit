import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb.js";
import { getFeatureRecord, activateFeature, syncTenantFeatureCache, getRequiredFeatureKeys, getMissingPrerequisites, getActiveFeatures } from "./features.js";
import { CATALOG_250_KEY, UNLIMITED_CATALOG_KEY } from "./modules.js";
import { getCouponDiscount, recordCouponUse } from "./coupon-codes.js";
import { logPlatformAction, PLATFORM_AUDIT_ACTIONS } from "./platform-audit.js";
import { calculateCommissionsForPayment } from "./partner-commission.js";

/* =========================================================
   FEATURE PAYMENT REQUESTS

   A feature is not access - access is a feature_activations row, and
   that row may only exist because money was collected and an admin
   confirmed it. This module is the only bridge between the two:

     tenant pays + submits proof  ->  feature_payment_requests (pending)
     admin verifies and approves   ->  feature_activations (active)

   There is no path that writes an activation row without a payment
   record behind it. The one other route to an activation is
   grantFeature() in lib/features.js, which demands a UTR (or an
   explicit, noted comp) for the same reason.

   Offline UPI, mirroring subscription_payment_requests: the tenant
   transfers to the business account and hands over the UTR and/or a
   screenshot. There is no gateway in this codebase, so "verified"
   means a human looked at the UTR and said yes. The code can enforce
   that a reference exists; it cannot enforce that the money arrived,
   and it does not pretend to.

   One request may cover several features ("featureKeys"), paid for
   with a single UTR - asking for three things and having three
   admin round-trips would be miserable for both sides.

   A tenant may have multiple open requests for different features.
   A feature already in an open request cannot be submitted again until
   that request is reviewed.
   ========================================================= */

export const FEATURE_REQUEST_STATUSES = ["pending", "approved", "rejected"];

/** Cap a single request so a fat-fingered payload cannot flood the queue. */
const MAX_KEYS_PER_REQUEST = 25;

/**
 * Resolve display labels for a set of feature keys.
 *
 * The request stores keys, not labels, so a label change in the catalog
 * shows up in old requests too. Falls back to the key itself rather
 * than rendering a blank.
 */
async function labelForKeys(featureKeys) {
  if (!featureKeys.length) return [];

  const db = getDb();

  /*
   * One round trip for the whole set. These are catalog lookups on a
   * ~10-row table that sit behind a list render, so N sequential
   * primary-key queries would be a needless N+1.
   */
  const { rows } = await db.query(
    `SELECT key, label FROM features WHERE key = ANY($1::text[])`,
    [featureKeys],
  );

  const labels = new Map(rows.map((row) => [row.key, row.label]));

  /* Fall back to the key itself rather than rendering a blank. */
  return featureKeys.map((key) => labels.get(key) || key);
}

/** Shape a row for the tenant UI and the admin queue. */
async function mapRequestRow(row) {
  const featureKeys = Array.isArray(row.featureKeys) ? row.featureKeys : [];

  return {
    id: row.id,
    tenantId: row.tenantId,
    tenantName: row.tenantName || null,
    tenantSlug: row.tenantSlug || null,
    featureKeys,
    featureLabels: await labelForKeys(featureKeys),
    amount: Number(row.amount || 0),
    /* Platform coupon code applied to this bill, if any. */
    couponCode: row.couponCode || null,
    discountAmount: Number(row.discountAmount || 0),
    upiTransactionId: row.upiTransactionId || null,
    paymentScreenshot: row.paymentScreenshot || null,
    status: row.status,
    adminNote: row.adminNote || null,
    rejectionReason: row.rejectionReason || null,
    submittedAt: row.submittedAt,
    reviewedAt: row.reviewedAt || null,
    reviewedBy: row.reviewedBy || null,
  };
}

/**
 * Price the feature bundle a tenant has in their cart, server-side.
 *
 * Returns { ok: true, amount } or { ok: false, error }. The Features
 * page uses this through `validate-coupon` so the discount shown in
 * the payment panel is computed from the catalog, never from a number
 * the browser sent.
 */
export async function getFeatureBundlePrice(featureKeys) {
  const { records, unknown } = await resolveFeatureKeys(featureKeys);

  if (!records.length) {
    return { ok: false, error: "Choose at least one feature." };
  }

  if (unknown.length) {
    return { ok: false, error: `Unknown feature: ${unknown.join(", ")}` };
  }

  return {
    ok: true,
    amount: records.reduce(
      (total, feature) => total + Number(feature.yearlyPrice || 0),
      0,
    ),
  };
}

const REQUEST_SELECT = `
  SELECT
    fpr.id,
    fpr."tenantId",
    t.name AS "tenantName",
    t.slug AS "tenantSlug",
    fpr."featureKeys",
    fpr.amount,
    fpr."couponCode",
    fpr."discountAmount",
    fpr."upiTransactionId",
    fpr."paymentScreenshot",
    fpr.status,
    fpr."adminNote",
    fpr."rejectionReason",
    fpr."submittedAt",
    fpr."reviewedAt",
    fpr."reviewedBy"
  FROM feature_payment_requests fpr
  LEFT JOIN tenants t ON t.id = fpr."tenantId"
`;

/**
 * Resolve feature keys to catalog records, preserving the requested
 * order and de-duplicating.
 *
 * Returns { records, unknown }. `unknown` is a non-empty list when the
 * tenant asked for something that does not exist, which the caller
 * treats as a bad request - the client must never be able to invent a
 * key and have it written.
 */
async function resolveFeatureKeys(featureKeys) {
  const unique = [];

  for (const key of featureKeys) {
    const clean = String(key || "").trim();

    if (clean && !unique.includes(clean)) unique.push(clean);
  }

  const records = [];
  const unknown = [];

  for (const key of unique) {
    /* Sequential, not Promise.all: this is a handful of primary-key
     * lookups on a 10-row table and the clearer error ordering is
     * worth more than the microseconds. */
    /* eslint-disable no-await-in-loop */
    const feature = await getFeatureRecord(key);

    if (feature) records.push(feature);
    else unknown.push(key);
  }

  return { records, unknown };
}

/**
 * A tenant submits payment for one or more features.
 *
 * The amount is ALWAYS recomputed here from `features.yearlyPrice` and
 * a client-supplied amount is ignored outright - the same rule the
 * plan flow follows. Anything the tenant submits is a request to be
 * charged this much, never a statement of what they owe.
 *
 * Returns { ok: true, request } or { ok: false, error }.
 */
export async function createFeatureRequest({
  tenantId,
  featureKeys,
  upiTransactionId = null,
  paymentScreenshot = null,
  couponCode = null,
}) {
  await ensureSchema();

  const db = getDb();

  if (!tenantId) {
    return { ok: false, error: "Tenant is required." };
  }

  const keys = Array.isArray(featureKeys) ? featureKeys : [];

  if (!keys.length) {
    return { ok: false, error: "Choose at least one feature." };
  }

  if (keys.length > MAX_KEYS_PER_REQUEST) {
    return {
      ok: false,
      error: `A single request can cover at most ${MAX_KEYS_PER_REQUEST} features.`,
    };
  }

  const ref = upiTransactionId ? String(upiTransactionId).trim() : "";
  const screenshot = paymentScreenshot ? String(paymentScreenshot).trim() : "";

  /* Same rule as the plan flow: a UTR or evidence of payment, at least. */
  if (!ref && !screenshot) {
    return {
      ok: false,
      error: "Add a UPI transaction ID or upload payment evidence.",
    };
  }

  const { records, unknown } = await resolveFeatureKeys(keys);

  if (unknown.length) {
    return { ok: false, error: `Unknown feature: ${unknown.join(", ")}` };
  }

  /*
   * The base feature is free and always on, so charging for it (or
   * "purchasing" it) is a no-op - refuse rather than silently drop it.
   */
  if (records.some((feature) => feature.isBase)) {
    return {
      ok: false,
      error: "Customer Login is always included and cannot be purchased.",
    };
  }

  for (const feature of records) {
    if (feature.status === "disabled") {
      return { ok: false, error: `${feature.label} is currently disabled.` };
    }

    if (feature.status === "hidden") {
      return { ok: false, error: `${feature.label} is not available right now.` };
    }
  }

  /*
   * The capped catalog tier must not be sold on top of the unlimited
   * tier. Reject before a payment request exists, otherwise the money
   * would be taken and the approval would then fail.
   */
  const buyingCapped = records.some((feature) => feature.key === CATALOG_250_KEY);
  const buyingUnlimited = records.some(
    (feature) => feature.key === UNLIMITED_CATALOG_KEY,
  );

  if (buyingCapped) {
    const activeKeys = new Set(await getActiveFeatures(tenantId));

    if (buyingUnlimited || activeKeys.has(UNLIMITED_CATALOG_KEY)) {
      return {
        ok: false,
        error:
          "Unlimited Category/Product Management already covers the capped tier - remove the capped feature from this request.",
      };
    }
  }

  /*
   * Prerequisites are checked against active ∪ same-bundle. Adding
   * `customers` and `membership` to one request is the normal upgrade and
   * must pass - the prerequisite row does not exist yet, but the tenant is
   * paying for it in this very transaction. Asking for `membership` alone
   * while `customers` is off is what gets refused, and the message names
   * what to add.
   */
  for (const feature of records) {
    /* eslint-disable no-await-in-loop */
    const missing = await getMissingPrerequisites(tenantId, feature.key, keys);

    if (missing.length) {
      return {
        ok: false,
        error: `${feature.label} needs ${missing.join(" and ")} to be active first - add ${
          missing.length === 1 ? "it" : "them"
        } to this request.`,
      };
    }
  }

  /* Never trust the client: sum the catalog ourselves. */
  const amount = records.reduce((total, feature) => total + Number(feature.yearlyPrice || 0), 0);

  /*
   * Coupon codes are optional, and like the amount they are re-priced
   * here rather than trusted from the browser: the client may show a
   * discount, but the row is written with what this function computes
   * from `coupon_codes`. An unknown, expired or exhausted code refuses
   * the whole request, matching the plan checkout's behaviour.
   */
  const cleanCouponCode = couponCode ? String(couponCode).trim() : "";

  let coupon = null;

  if (cleanCouponCode) {
    coupon = await getCouponDiscount(cleanCouponCode, amount, db);

    if (!coupon) {
      return { ok: false, error: "Invalid or expired coupon code." };
    }
  }

  const payableAmount = coupon ? coupon.amount : amount;
  const discountAmount = coupon ? coupon.discountAmount : 0;

  /* Do not accept duplicate payments for features already under review. */
  const { rows: pendingRows } = await db.query(
    `
      SELECT id, "featureKeys", amount, "submittedAt"
      FROM feature_payment_requests
      WHERE "tenantId" = $1
        AND status = 'pending'
        AND "featureKeys" ?| $2::text[]
      ORDER BY "submittedAt" DESC
      LIMIT 1
    `,
    [tenantId, records.map((feature) => feature.key)],
  );

  if (pendingRows[0]) {
    const pendingKeys = Array.isArray(pendingRows[0].featureKeys)
      ? pendingRows[0].featureKeys
      : [];
    const alreadyPending = records
      .filter((feature) => pendingKeys.includes(feature.key))
      .map((feature) => feature.label);

    return {
      ok: false,
      error: `${alreadyPending.join(", ")} ${
        alreadyPending.length === 1 ? "is" : "are"
      } already awaiting confirmation.`,
      request: await mapRequestRow(pendingRows[0]),
    };
  }

  /* A UTR identifies one payment. Reusing one would let a single
   * transfer unlock an unbounded amount of access. */
  if (ref) {
    const { rows: duplicateRows } = await db.query(
      `
        SELECT id, "tenantId", amount, status
        FROM feature_payment_requests
        WHERE LOWER("upiTransactionId") = LOWER($1)
        LIMIT 1
      `,
      [ref],
    );

    if (duplicateRows[0]) {
      return {
        ok: false,
        error: "This UPI transaction ID has already been submitted.",
        request: await mapRequestRow(duplicateRows[0]),
      };
    }
  }

  const id = uuid();
  const submittedAt = new Date().toISOString();

  const { rows } = await db.query(
    `
      INSERT INTO feature_payment_requests (
        id, "tenantId", "featureKeys", amount,
        "couponCode", "discountAmount",
        "upiTransactionId", "paymentScreenshot",
        status, "adminNote", "rejectionReason",
        "submittedAt", "reviewedAt", "reviewedBy"
      )
      VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, $8, 'pending', NULL, NULL, $9, NULL, NULL)
      RETURNING *
    `,
    [
      id,
      tenantId,
      JSON.stringify(records.map((feature) => feature.key)),
      payableAmount,
      coupon?.code || null,
      discountAmount,
      ref || null,
      screenshot || null,
      submittedAt,
    ],
  );

  /* Only once the row exists - a failed insert must not burn a use. */
  if (coupon) {
    await recordCouponUse(coupon.code, db);
  }

  return {
    ok: true,
    request: await mapRequestRow(rows[0]),
  };
}

/** The tenant's newest open request, or null. */
export async function getTenantFeatureRequest(tenantId) {
  await ensureSchema();

  if (!tenantId) return null;

  const db = getDb();

  const { rows } = await db.query(
    `
      ${REQUEST_SELECT}
      WHERE fpr."tenantId" = $1
        AND fpr.status = 'pending'
      ORDER BY fpr."submittedAt" DESC
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] ? await mapRequestRow(rows[0]) : null;
}

/** All open requests for a tenant, newest first. */
export async function getTenantPendingFeatureRequests(tenantId) {
  await ensureSchema();

  if (!tenantId) return [];

  const db = getDb();

  const { rows } = await db.query(
    `
      ${REQUEST_SELECT}
      WHERE fpr."tenantId" = $1
        AND fpr.status = 'pending'
      ORDER BY fpr."submittedAt" DESC
    `,
    [tenantId],
  );

  const requests = [];

  for (const row of rows) {
    /* eslint-disable no-await-in-loop */
    requests.push(await mapRequestRow(row));
  }

  return requests;
}

/** Recent payment requests for a tenant's billing history. */
export async function getTenantFeaturePaymentHistory(tenantId, limit = 100) {
  await ensureSchema();

  if (!tenantId) return [];

  const db = getDb();
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 100));
  const { rows } = await db.query(
    `
      SELECT
        id,
        "featureKeys",
        amount,
        "couponCode",
        "discountAmount",
        "upiTransactionId",
        status,
        "rejectionReason",
        "submittedAt",
        "reviewedAt"
      FROM feature_payment_requests
      WHERE "tenantId" = $1
      ORDER BY "submittedAt" DESC
      LIMIT $2
    `,
    [tenantId, safeLimit],
  );

  const allFeatureKeys = [
    ...new Set(
      rows.flatMap((row) =>
        Array.isArray(row.featureKeys) ? row.featureKeys : [],
      ),
    ),
  ];
  const allFeatureLabels = await labelForKeys(allFeatureKeys);
  const labelsByKey = new Map(
    allFeatureKeys.map((key, index) => [key, allFeatureLabels[index]]),
  );
  const history = [];

  for (const row of rows) {
    const featureKeys = Array.isArray(row.featureKeys) ? row.featureKeys : [];

    history.push({
      id: row.id,
      featureKeys,
      featureLabels: featureKeys.map((key) => labelsByKey.get(key) || key),
      amount: Number(row.amount || 0),
      couponCode: row.couponCode || null,
      discountAmount: Number(row.discountAmount || 0),
      upiTransactionId: row.upiTransactionId || null,
      status: row.status,
      rejectionReason: row.rejectionReason || null,
      submittedAt: row.submittedAt,
      reviewedAt: row.reviewedAt || null,
    });
  }

  return history;
}

/** The feature keys on a tenant's open request - for the Features page. */
export async function getPendingFeatureKeys(tenantId) {
  const requests = await getTenantPendingFeatureRequests(tenantId);

  return [...new Set(requests.flatMap((request) => request.featureKeys))];
}

/**
 * The admin queue. Newest first, optionally filtered to one status.
 * `status: "all"` (or null) returns everything.
 */
export async function getFeatureRequests({ status = "pending", limit = 100 } = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));

  const filtered = status && status !== "all" && FEATURE_REQUEST_STATUSES.includes(status);

  const { rows } = await db.query(
    `
      ${REQUEST_SELECT}
      ${filtered ? "WHERE fpr.status = $1" : ""}
      ORDER BY
        CASE WHEN fpr.status = 'pending' THEN 0 ELSE 1 END,
        fpr."submittedAt" DESC
      LIMIT ${filtered ? "$2" : "$1"}
    `,
    filtered ? [status, safeLimit] : [safeLimit],
  );

  const requests = [];

  for (const row of rows) {
    /* Sequential: each row resolves a handful of catalog keys. */
    /* eslint-disable no-await-in-loop */
    requests.push(await mapRequestRow(row));
  }

  return requests;
}

/** How many requests are waiting - for the dashboard badge. */
export async function countPendingFeatureRequests() {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT COUNT(*)::integer AS count
      FROM feature_payment_requests
      WHERE status = 'pending'
    `,
  );

  return Number(rows[0]?.count || 0);
}

/**
 * Order a bundle so every feature's prerequisites come before it.
 *
 * activateFeature refuses a feature whose prerequisite isn't active yet,
 * and approveFeatureRequest activates a bundle one row at a time inside a
 * transaction that rolls the whole thing back on the first failure. So a
 * paid bundle of {membership, customers} would abort purely because of
 * the order the catalog happened to list them in. Sorting removes that
 * luck: prerequisites activate first, dependents find them already on.
 *
 * Stable - features with no unmet dependency keep their catalog order, and
 * ties are broken by original position rather than by key name.
 */
function orderByPrerequisite(records) {
  const byKey = new Map(records.map((record) => [record.key, record]));

  const placed = new Set();

  const sorted = [];

  const visit = (record) => {
    if (!record || placed.has(record.key)) return;

    /*
     * Mark before recursing so a cyclic `requires` (not possible today,
     * and rejected below anyway) can't spin forever. The dependency that
     * matters - activating the prerequisite itself - still runs, because
     * its own prerequisites are visited first.
     */
    placed.add(record.key);

    for (const required of getRequiredFeatureKeys(record.key)) {
      visit(byKey.get(required));
    }

    sorted.push(record);
  };

  records.forEach(visit);

  return sorted;
}

/**
 * Approve a request: the money is confirmed, so the features switch on.
 *
 * Atomic on purpose. A bundle either activates completely or not at
 * all - a tenant who paid for three features and got two would have
 * paid for a state nobody offered. The request row is locked FOR UPDATE
 * so two admins clicking Approve at the same moment cannot both win.
 *
 * The enabledModules mirror is synced once after COMMIT rather than
 * inside the transaction: syncTenantFeatureCache reads through the pool
 * and would not see the uncommitted activations.
 *
 * Returns { ok: true, request, activations } or { ok: false, error }.
 */
export async function approveFeatureRequest({ requestId, admin = null, adminNote = null }) {
  await ensureSchema();

  const db = getDb();

  const note = adminNote ? String(adminNote).trim() : "";
  const reviewedAt = new Date().toISOString();

  const client = await db.connect();

  let request = null;
  let activations = [];
  let collected = 0;

  try {
    await client.query("BEGIN");

    const { rows: lockedRows } = await client.query(
      `
        SELECT fpr.*, t.name AS "tenantName"
        FROM feature_payment_requests fpr
        LEFT JOIN tenants t ON t.id = fpr."tenantId"
        WHERE fpr.id = $1
        FOR UPDATE OF fpr
      `,
      [requestId],
    );

    const locked = lockedRows[0];

    if (!locked) {
      throw new Error("Feature payment request not found.");
    }

    if (locked.status !== "pending") {
      throw new Error(`This request has already been ${locked.status}.`);
    }

    const keys = Array.isArray(locked.featureKeys) ? locked.featureKeys : [];

    if (!keys.length) {
      throw new Error("This request has no features attached.");
    }

    /*
     * Split the recorded total across the features by catalog price.
     *
     * The activation row is the per-feature ledger, so each needs an
     * amount - but a bundle was paid as ONE sum, and inventing a
     * per-feature split (dividing evenly, say) would put a number in
     * the books that nobody agreed to. So each feature is booked at its
     * own catalog price and the total is reconciled against what was
     * actually collected: exact match books normally, and a mismatch
     * (a discount, a partial payment) is booked on the first feature so
     * the rows still sum to the money in.
     */
    const { records: rawRecords, unknown } = await resolveFeatureKeys(keys);

    if (unknown.length) {
      throw new Error(`Unknown feature in request: ${unknown.join(", ")}`);
    }

    /*
     * Activate prerequisites before dependents - see orderByPrerequisite.
     * The total below is order-independent, so sorting only affects the
     * sequence rows are written in.
     */
    const records = orderByPrerequisite(rawRecords);

    const catalogTotal = records.reduce(
      (total, feature) => total + Number(feature.yearlyPrice || 0),
      0,
    );

    const collectedAmount = Number(locked.amount || 0);

    collected = collectedAmount;

    const exact = Math.abs(catalogTotal - collectedAmount) < 0.01;

    const adjustment = exact ? 0 : collectedAmount - catalogTotal;

    for (let index = 0; index < records.length; index += 1) {
      /* eslint-disable no-await-in-loop */
      const feature = records[index];

      const isAdjusted = !exact && index === 0;

      const result = await activateFeature({
        tenantId: locked.tenantId,
        featureKey: feature.key,
        paymentType: "manual",
        paymentRef: locked.upiTransactionId || null,
        activatedBy: admin?.userId || admin?.id || null,
        source: "payment",
        adminNote: note || null,
        amount: Number(feature.yearlyPrice || 0) + (isAdjusted ? adjustment : 0),
        client,
      });

      if (!result.ok) {
        /* One bad feature must not leave the rest activated. */
        throw new Error(result.error);
      }

      activations.push(result.activation);
    }

    const { rows: updatedRows } = await client.query(
      `
        UPDATE feature_payment_requests
        SET status = 'approved',
            "adminNote" = $2,
            "reviewedAt" = $3,
            "reviewedBy" = $4
        WHERE id = $1
        RETURNING *
      `,
      [requestId, note || null, reviewedAt, admin?.userId || admin?.id || null],
    );

    request = updatedRows[0];

    /*
     * Book partner commissions inside the SAME transaction, but behind a
     * savepoint: the merchant has paid and the modules are live, so a
     * commission-engine failure must not roll the approval back. Rolling
     * back to the savepoint discards only the commission writes, and the
     * partial unique index keeps this idempotent if the approval is ever
     * retried.
     */
    await client.query("SAVEPOINT partner_commission");

    try {
      await calculateCommissionsForPayment({
        tenantId: locked.tenantId,
        sourceType: "feature_payment",
        sourceRequestId: requestId,
        amount: collected,
        featureKeys: request.featureKeys,
        approvedAt: reviewedAt,
        db: client,
      });

      await client.query("RELEASE SAVEPOINT partner_commission");
    } catch (commissionError) {
      await client.query("ROLLBACK TO SAVEPOINT partner_commission").catch(() => {});

      console.error(
        `Partner commission booking failed for feature request ${requestId}:`,
        commissionError,
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});

    return { ok: false, error: error?.message || "Could not approve the request." };
  } finally {
    client.release();
  }

  /*
   * Past the commit, so the mirror sees the new activations.
   */
  try {
    await syncTenantFeatureCache(request.tenantId);
  } catch (error) {
    console.error(
      `Feature cache sync failed after approving ${requestId}:`,
      error,
    );
  }

  await logPlatformAction({
    action: PLATFORM_AUDIT_ACTIONS.feature_payment_approved,
    user: admin,
    targetType: "tenant",
    targetId: request.tenantId,
    targetLabel: request.tenantName || null,
    summary: `Approved feature payment of ${collected} for ${activations.length} feature(s)`,
    detail: {
      requestId,
      featureKeys: request.featureKeys,
      amount: collected,
      upiTransactionId: request.upiTransactionId,
      note: note || null,
    },
  });

  return {
    ok: true,
    request: await mapRequestRow(request),
    activations,
  };
}

/**
 * Reject a request. Nothing is activated and the reason is shown to
 * the tenant, so they know what to fix before paying again.
 */
export async function rejectFeatureRequest({ requestId, admin = null, reason = null }) {
  await ensureSchema();

  const db = getDb();

  const cleanReason = reason ? String(reason).trim() : "";

  if (!cleanReason) {
    return { ok: false, error: "A rejection needs a reason for the tenant." };
  }

  const { rows } = await db.query(
    `
      UPDATE feature_payment_requests
      SET status = 'rejected',
          "rejectionReason" = $2,
          "reviewedAt" = $3,
          "reviewedBy" = $4
      WHERE id = $1
        AND status = 'pending'
      RETURNING *, (SELECT name FROM tenants WHERE id = "tenantId") AS "tenantName"
    `,
    [requestId, cleanReason, new Date().toISOString(), admin?.userId || admin?.id || null],
  );

  if (!rows[0]) {
    return { ok: false, error: "Request not found, or it was already reviewed." };
  }

  const request = await mapRequestRow(rows[0]);

  await logPlatformAction({
    action: PLATFORM_AUDIT_ACTIONS.feature_payment_rejected,
    user: admin,
    targetType: "tenant",
    targetId: request.tenantId,
    targetLabel: request.tenantName || null,
    summary: `Rejected feature payment of ${request.amount}`,
    detail: {
      requestId,
      featureKeys: request.featureKeys,
      amount: request.amount,
      reason: cleanReason,
    },
  });

  return { ok: true, request };
}
