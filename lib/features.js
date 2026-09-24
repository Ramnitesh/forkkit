import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb";
import { FEATURES, getFeatureCatalog, getFeatureLabel } from "./modules";

/* =========================================================
   FEATURE ACTIVATION ENGINE

   feature_activations is the single source of truth for what a
   tenant can use. One row per (tenant, feature), never deleted —
   expired features drop out of the sidebar but keep all data for
   renewal.
========================================================= */

/**
 * Flip stale active activations to 'expired'. Cheap single UPDATE,
 * safe to call on every read. Expired features keep their rows (and
 * the tenant's data) so they can be renewed later.
 */
export async function expireStaleActivations(tenantId) {
  await ensureSchema();

  const db = getDb();

  await db.query(
    `
      UPDATE feature_activations
      SET status = 'expired', "updatedAt" = $2
      WHERE "tenantId" = $1
        AND status = 'active'
        AND "expiresAt" IS NOT NULL
        AND "expiresAt" <= $2
    `,
    [tenantId, new Date().toISOString()],
  );
}

/**
 * The tenant's active feature keys, after the expiry sweep.
 * customerLogin is always included — it is the free base feature.
 */
export async function getActiveFeatures(tenantId) {
  if (!tenantId) return ["customerLogin"];

  await expireStaleActivations(tenantId);

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT "featureKey"
      FROM feature_activations
      WHERE "tenantId" = $1
        AND status = 'active'
    `,
    [tenantId],
  );

  const keys = rows.map((row) => row.featureKey);

  if (!keys.includes("customerLogin")) {
    keys.unshift("customerLogin");
  }

  return keys;
}

/**
 * Full activation state for one tenant, joined with the catalog —
 * everything the Features page renders. `active` features show
 * Activated/Manage + renewal info; the rest show Activate.
 */
export async function getTenantFeatureStates(tenantId) {
  await expireStaleActivations(tenantId);

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        id, "featureKey", status, "startedAt", "expiresAt",
        amount, "paymentType", "paymentRef", "createdAt", "updatedAt"
      FROM feature_activations
      WHERE "tenantId" = $1
    `,
    [tenantId],
  );

  const byKey = Object.fromEntries(rows.map((row) => [row.featureKey, row]));

  return getFeatureCatalog().map((feature) => {
    const activation = byKey[feature.key] || null;

    return {
      ...feature,

      /* Feature page state */
      state: activation
        ? activation.status === "active"
          ? "active"
          : activation.status
        : "available",

      activation: activation
        ? {
            id: activation.id,
            status: activation.status,
            startedAt: activation.startedAt,
            expiresAt: activation.expiresAt,
            amount: Number(activation.amount || 0),
            paymentType: activation.paymentType,
            paymentRef: activation.paymentRef,
          }
        : null,
    };
  });
}

/**
 * Activate (or renew) a feature for a tenant.
 *
 * paymentType: 'manual' (counter payment recorded by the owner) or
 * 'online' (payment reference supplied by the caller).
 *
 * Renewal stacks on the current expiry instead of losing days.
 *
 * Returns { ok, activation } or { ok: false, error }.
 */
export async function activateFeature({
  tenantId,
  featureKey,
  paymentType = "manual",
  paymentRef = null,
  activatedBy = null,
}) {
  const feature = FEATURES[featureKey];

  if (!feature) {
    return { ok: false, error: "Unknown feature" };
  }

  await expireStaleActivations(tenantId);

  const db = getDb();

  const now = new Date();

  const amount = Math.max(0, Number(feature.yearlyPrice || 0));

  /*
   * Any prior row? (active, expired or deactivated — the unique index
   * allows only one per tenant+feature, so re-activation UPDATES it
   * instead of inserting.)
   */
  const { rows: existingRows } = await db.query(
    `
      SELECT id, status, "expiresAt"
      FROM feature_activations
      WHERE "tenantId" = $1
        AND "featureKey" = $2
      LIMIT 1
    `,
    [tenantId, featureKey],
  );

  const existing = existingRows[0] || null;

  /*
   * Renewal stacking: when the current window is still active and in
   * the future, the new year starts where it ends — no lost days.
   */
  let startedAt = now;

  if (existing && existing.status === "active" && existing.expiresAt) {
    const previous = new Date(existing.expiresAt);

    if (!Number.isNaN(previous.getTime()) && previous > now) {
      startedAt = previous;
    }
  }

  const expiresAt = new Date(startedAt);

  expiresAt.setDate(expiresAt.getDate() + 365);

  const isRenewal = Boolean(existing);

  if (existing) {
    /*
     * Renewal / re-activation: revive the same row.
     */
    await db.query(
      `
        UPDATE feature_activations
        SET
          status = 'active',
          "startedAt" = $3,
          "expiresAt" = $4,
          amount = $5,
          "paymentType" = $6,
          "paymentRef" = $7,
          "activatedBy" = $8,
          "updatedAt" = $9
        WHERE id = $1 AND "tenantId" = $2
      `,
      [
        existing.id,
        tenantId,
        startedAt.toISOString(),
        expiresAt.toISOString(),
        amount,
        paymentType,
        paymentRef,
        activatedBy,
        now.toISOString(),
      ],
    );

    await syncTenantFeatureCache(tenantId);

    return {
      ok: true,
      renewed: isRenewal,
      activation: {
        id: existing.id,
        featureKey,
        startedAt: startedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        amount,
      },
    };
  }

  const id = uuid();

  await db.query(
    `
      INSERT INTO feature_activations (
        id, "tenantId", "featureKey", status,
        "startedAt", "expiresAt", amount,
        "paymentType", "paymentRef", "activatedBy",
        "createdAt", "updatedAt"
      )
      VALUES ($1, $2, $3, 'active', $4, $5, $6, $7, $8, $9, $10, $10)
    `,
    [
      id,
      tenantId,
      featureKey,
      startedAt.toISOString(),
      expiresAt.toISOString(),
      amount,
      paymentType,
      paymentRef,
      activatedBy,
      now.toISOString(),
    ],
  );

  await syncTenantFeatureCache(tenantId);

  return {
    ok: true,
    activation: {
      id,
      featureKey,
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      amount,
    },
  };
}

/**
 * Turn a feature off at the tenant's request. The row is kept with
 * status 'deactivated' so history (and renewal) stays available.
 */
export async function deactivateFeature(tenantId, featureKey) {
  if (featureKey === "customerLogin") {
    return { ok: false, error: "Customer Login is always included" };
  }

  await ensureSchema();

  const db = getDb();

  const { rowCount } = await db.query(
    `
      UPDATE feature_activations
      SET status = 'deactivated', "updatedAt" = $3
      WHERE "tenantId" = $1
        AND "featureKey" = $2
        AND status = 'active'
    `,
    [tenantId, featureKey, new Date().toISOString()],
  );

  if (!rowCount) {
    return { ok: false, error: "Feature is not active" };
  }

  await syncTenantFeatureCache(tenantId);

  return { ok: true };
}

/**
 * Mirror the active feature keys onto tenants.enabledModules so the
 * rest of the app (nav, gating, payloads) keeps a fast summary.
 */
export async function syncTenantFeatureCache(tenantId) {
  const features = await getActiveFeatures(tenantId);

  const db = getDb();

  await db.query(
    `
      UPDATE tenants
      SET "enabledModules" = $1::jsonb
      WHERE id = $2
    `,
    [JSON.stringify(features), tenantId],
  );

  return features;
}

/**
 * Guard used by API routes — mirrors the previous requireModule
 * response shape so callers don't change.
 */
export async function tenantHasFeature(tenantId, featureKey) {
  const features = await getActiveFeatures(tenantId);

  return features.includes(featureKey);
}

export { getFeatureLabel };
