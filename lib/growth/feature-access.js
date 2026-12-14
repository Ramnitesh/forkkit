/*
 * What a tenant has switched on: expiry, prerequisites, the Features page
 * state and the tenants.enabledModules mirror.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { FEATURES, BASE_FEATURE_KEY } from "../business/modules.js";
import { getFeatureCatalog, getRequiredFeatureKeys } from "./feature-catalog.js";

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
 * Prerequisites of `featureKey` that are NOT satisfied, as labels ready for
 * an error message. Empty when the feature can be activated now.
 *
 * `alsoActiveKeys` treats extra keys as already-on. A feature payment
 * request covering {customers, membership} is the common upgrade path, so
 * membership must accept the customers sitting in the same bundle as
 * satisfying its requirement even though that row is not active yet.
 *
 * Resolved from lib/business/modules.js rather than the `features` table on purpose:
 * `requires` is a structural rule about the catalog, not something a
 * platform admin edits, so it needs no column and no migration.
 */
export async function getMissingPrerequisites(
  tenantId,
  featureKey,
  alsoActiveKeys = [],
  db = null,
) {
  const required = getRequiredFeatureKeys(featureKey);

  if (!required.length) return [];

  const on = new Set([
    ...(await getActiveFeatures(tenantId, db)),
    ...(Array.isArray(alsoActiveKeys) ? alsoActiveKeys : []),
  ]);

  return required
    .filter((key) => !on.has(key))
    .map((key) => FEATURES[key]?.label || key);
}

/**
 * Tenant's active feature keys, after the expiry sweep.
 *
 * Base features (customerLogin) are always included, and any feature
 * the platform admin has globally disabled is filtered out - the
 * activation row is left untouched so re-enabling restores it for
 * every tenant at once.
 *
 * Single round trip: the base-feature list and the activation list
 * are unioned server-side.
 *
 * `db` lets a caller read through its own connection. Approving a
 * bundle runs inside a transaction: the prerequisite was activated
 * rows earlier on the SAME transaction, and the pool would not see
 * it yet - without the override, approving {customers, membership}
 * would bounce on "Membership needs Customers to be active first"
 * even though customers was activated a line above.
 */
export async function getActiveFeatures(tenantId, db = null) {
  if (!tenantId) return [BASE_FEATURE_KEY];

  await expireStaleActivations(tenantId);

  db = db || getDb();

  const { rows } = await db.query(
    `
      SELECT "featureKey"
      FROM (
        SELECT fa."featureKey"
        FROM feature_activations fa
        WHERE fa."tenantId" = $1
          AND fa.status = 'active'
          AND NOT EXISTS (
            SELECT 1
            FROM features f
            WHERE f.key = fa."featureKey"
              AND f.status = 'disabled'
          )

        UNION

        SELECT f.key AS "featureKey"
        FROM features f
        WHERE f."isBase" = true
          AND f.status <> 'disabled'
      ) active
      ORDER BY "featureKey" ASC
    `,
    [tenantId],
  );

  const keys = rows.map((row) => row.featureKey);

  if (!keys.includes(BASE_FEATURE_KEY)) {
    keys.unshift(BASE_FEATURE_KEY);
  }

  return keys;
}

/**
 * Full activation state for one tenant, joined with the catalog -
 * everything the Features page renders.
 *
 * 'hidden' and 'disabled' features are filtered out: they are not
 * purchasable, so showing an Activate button would dead-end. The
 * platform admin view (getPlatformFeatureCatalog) does show them.
 *
 * `pendingKeys` is the feature-key list of the tenant's open payment
 * request. It is passed in rather than looked up here so this module
 * stays free of a dependency on the payment-request layer, and so the
 * caller can use a single connection for both reads. Those features
 * report state 'pending' so the page can say "awaiting approval"
 * instead of offering a button that would be a no-op.
 */
export async function getTenantFeatureStates(tenantId, pendingKeys = []) {
  await expireStaleActivations(tenantId);

  const db = getDb();

  const catalog = await getFeatureCatalog();

  const { rows } = await db.query(
    `
      SELECT
        id, "featureKey", status, "startedAt", "expiresAt",
        amount, "paymentType", "paymentRef", source, "adminNote",
        "createdAt", "updatedAt"
      FROM feature_activations
      WHERE "tenantId" = $1
    `,
    [tenantId],
  );

  const byKey = Object.fromEntries(rows.map((row) => [row.featureKey, row]));

  const pending = new Set(pendingKeys);

  /*
   * Storefront Pro is the base plan's own card on the Features page -
   * it must never also appear in the module marketplace, whose cart
   * would offer it for a second, nonexistent payment. It is excluded
   * here (the single gateway that feeds the tenant's grid) rather than
   * in the API route so every tenant-side caller agrees.
   */
  const catalogWithoutBasePlan = catalog.filter(
    (feature) => feature.status === "available" || byKey[feature.key],
  );

  return catalogWithoutBasePlan
    .filter((feature) => feature.status === "available" || byKey[feature.key])
    .map((feature) => {
      const activation = byKey[feature.key] || null;

      return {
        ...feature,

        /* An open request outranks a lapsed row: the tenant already
         * paid and is waiting, so do not offer to pay again. */
        state: pending.has(feature.key)
          ? "pending"
          : activation
            ? activation.status === "active"
              ? "active"
              : activation.status
            : "available",

        pending: pending.has(feature.key),

        activation: activation
          ? {
              id: activation.id,
              status: activation.status,
              startedAt: activation.startedAt,
              expiresAt: activation.expiresAt,
              amount: Number(activation.amount || 0),
              paymentType: activation.paymentType,
              paymentRef: activation.paymentRef,
              source: activation.source || "tenant",
              adminNote: activation.adminNote || null,
            }
          : null,
      };
    });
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
 * Guard used by API routes - mirrors the previous requireModule
 * response shape so callers don't change.
 */
export async function tenantHasFeature(tenantId, featureKey) {
  const features = await getActiveFeatures(tenantId);

  return features.includes(featureKey);
}
