import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb.js";
import {
  FEATURES,
  getFeatureCatalog as getSeedCatalog,
  getFeatureLabel,
  BASE_FEATURE_KEY,
  STOREFRONT_PRO_KEY,
  CATALOG_250_KEY,
  UNLIMITED_CATALOG_KEY,
  FEATURE_STATUSES,
  isBaseFeature,
} from "./modules.js";

/* =========================================================
   FEATURE ACTIVATION ENGINE

   feature_activations is the single source of truth for what a
   tenant can use. One row per (tenant, feature), never deleted -
   expired features drop out of the sidebar but keep all data for
   renewal.

   The catalog itself (label, price, availability) lives in the
   `features` table, seeded from lib/modules.js. Platform admins own
   it via /platform/features. lib/modules.js stays the fallback so
   gating still resolves labels if the table is empty.

   Two independent kill switches stack:
     features.status = 'disabled'  → off for every tenant, globally
     tenants.status  = 'suspended' → the whole business is locked out
   ========================================================= */

/** Map a `features` row to the shape the UI expects. */
function mapFeatureRow(row) {
  return {
    key: row.key,
    label: row.label,
    description: row.description || "",
    icon: row.icon || "",
    yearlyPrice: Number(row.yearlyPrice || 0),
    status: row.status || "available",
    isBase: Boolean(row.isBase),
    sortOrder: Number(row.sortOrder || 0),
    productLimit: normalizeLimit(row.productLimit),
    categoryLimit: normalizeLimit(row.categoryLimit),
    imageLimit: normalizeLimit(row.imageLimit),
    updatedAt: row.updatedAt || null,
  };
}

/** null / blank / negative means unlimited. */
function normalizeLimit(value) {
  if (value === null || value === undefined || value === "") return null;

  const limit = Number(value);

  return Number.isFinite(limit) && limit >= 0 ? Math.trunc(limit) : null;
}

/**
 * The full catalog from the DB, in admin-defined order.
 *
 * Falls back to the lib/modules.js constant (with default prices and
 * 'available' status) if the table is somehow empty, so a fresh or
 * partially migrated database still renders the Features page.
 */
export async function getFeatureCatalog() {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        key, label, description, icon,
        "yearlyPrice", status, "isBase", "sortOrder",
        "productLimit", "categoryLimit", "imageLimit", "updatedAt"
      FROM features
      ORDER BY "sortOrder" ASC, key ASC
    `,
  );

  if (!rows.length) {
    return getSeedCatalog().map((feature, index) => ({
      key: feature.key,
      label: feature.label,
      description: feature.description || "",
      icon: feature.icon || "",
      yearlyPrice: Number(feature.yearlyPrice || 0),
      status: "available",
      isBase: isBaseFeature(feature.key),
      sortOrder: index,
      productLimit: normalizeLimit(feature.productLimit),
      categoryLimit: normalizeLimit(feature.categoryLimit),
      imageLimit: normalizeLimit(feature.imageLimit),
      updatedAt: null,
    }));
  }

  return rows.map(mapFeatureRow);
}

/** One feature's DB record, or null when the key is unknown. */
export async function getFeatureRecord(featureKey) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        key, label, description, icon,
        "yearlyPrice", status, "isBase", "sortOrder",
        "productLimit", "categoryLimit", "imageLimit", "updatedAt"
      FROM features
      WHERE key = $1
      LIMIT 1
    `,
    [featureKey],
  );

  if (rows[0]) return mapFeatureRow(rows[0]);

  /* Fall back to the seed catalog for keys not yet migrated. */
  const seed = FEATURES[featureKey];

  if (!seed) return null;

  return {
    key: seed.key,
    label: seed.label,
    description: seed.description || "",
    icon: seed.icon || "",
    yearlyPrice: Number(seed.yearlyPrice || 0),
    status: "available",
    isBase: isBaseFeature(seed.key),
    sortOrder: Object.keys(FEATURES).indexOf(seed.key),
    productLimit: normalizeLimit(seed.productLimit),
    categoryLimit: normalizeLimit(seed.categoryLimit),
    imageLimit: normalizeLimit(seed.imageLimit),
    updatedAt: null,
  };
}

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
 * Feature keys that `featureKey` needs switched on before it can be used.
 *
 * Declared as `requires` in the lib/modules.js catalog (see customerWallet
 * and membership, which both need customerLogin's customer directory to
 * attach a balance or a plan to). Returns [] for features with no
 * dependency, so callers can iterate unconditionally.
 */
export function getRequiredFeatureKeys(featureKey) {
  const requires = FEATURES[featureKey]?.requires;

  return requires ? [requires] : [];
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
 * Resolved from lib/modules.js rather than the `features` table on purpose:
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
    (feature) => feature.key !== STOREFRONT_PRO_KEY,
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
 * Activate (or renew) a feature for a tenant.
 *
 * source:
 *   'payment' - a verified payment. feature_payment_requests was
 *               approved by a platform admin; `amount` is the money
 *               actually received and `paymentRef` the UTR.
 *   'admin'   - granted directly by a platform admin who already
 *               collected and verified the money offline.
 *   'plan'    - materialized automatically by a paid subscription
 *               plan (premiumStorefront + unlimitedCatalog). A
 *               downgrade deactivates only these rows, so add-ons the
 *               tenant purchased separately keep running.
 *   'tenant'  - legacy/unpaid self-serve. No longer reachable through
 *               the API; kept so the engine stays generic and
 *               grandfathered rows keep their original provenance.
 *
 * paymentType: 'manual' (UPI recorded by the owner), 'online',
 * 'admin-manual', or 'comp' for a deliberate no-cost grant (which
 * requires an adminNote, and is recorded as a comp, not a payment).
 *
 * `amount` overrides the catalog price - always pass the amount that
 * was actually paid. When omitted it falls back to the catalog price
 * for a tenant activation and 0 for an admin grant.
 *
 * `client` runs the writes inside a caller's transaction, so approving
 * a multi-feature bundle is all-or-nothing. The enabledModules mirror
 * is deliberately NOT synced when a client is passed: the cache read
 * would use a different connection and miss uncommitted rows, so the
 * caller syncs once after it commits.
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
  source = null,
  adminNote = null,
  amount = null,
  client = null,
}) {
  const feature = await getFeatureRecord(featureKey);

  if (!feature) {
    return { ok: false, error: "Unknown feature" };
  }

  const effectiveSource = source || "tenant";

  const isAdminGrant = effectiveSource === "admin";

  /*
   * 'disabled' is the global kill switch - nobody may activate it.
   * 'hidden' just means off the marketplace, so a tenant that already
   * holds it can still renew, and a payment the admin has verified may
   * still be approved. Only an unverified self-serve attempt is
   * refused outright.
   */
  if (feature.status === "disabled") {
    return { ok: false, error: `${feature.label} is currently disabled by the platform.` };
  }

  if (effectiveSource === "tenant" && feature.status === "hidden") {
    return { ok: false, error: `${feature.label} is not available right now.` };
  }

  /*
   * Catalog tiers supersede each other. Unlimited can always be
   * activated (it is the upgrade path from 250), but selling the capped
   * tier on top of unlimited would charge for a lower cap.
   */
  if (featureKey === CATALOG_250_KEY) {
    const active = await getActiveFeatures(tenantId, client || null);

    if (active.includes(UNLIMITED_CATALOG_KEY)) {
      return {
        ok: false,
        error:
          "Unlimited Category/Product Management is already active - the capped tier is not needed.",
      };
    }
  }

  /*
   * Prerequisites (customerWallet and membership both need the customer
   * directory). Enforced for every source, admin included: the rule is
   * about what the feature is coherent without, not about who is paying.
   * An admin activating a bundle must therefore include the prerequisite
   * in the same bundle.
   */
  const missing = await getMissingPrerequisites(
    tenantId,
    featureKey,
    [],
    client || null,
  );

  if (missing.length) {
    return {
      ok: false,
      error: `${feature.label} needs ${missing.join(" and ")} to be active first.`,
    };
  }

  await expireStaleActivations(tenantId);

  const db = client || getDb();

  const now = new Date();

  /*
   * The recorded amount always wins over the catalog price: a discount
   * or a partial payment is real money, and the activation row is the
   * ledger of what was collected.
   */
  /*
   * The recorded amount always wins over the catalog price: a discount
   * or a partial payment is real money, and the activation row is the
   * ledger of what was collected.
   *
   * The null/undefined/"" guard is load-bearing. Number(null) and
   * Number("") are both 0 rather than NaN, so without it a caller that
   * simply omits the amount would book a silent zero-amount grant
   * instead of falling through to the catalog price.
   */
  const hasRecordedAmount =
    amount !== null && amount !== undefined && String(amount).trim() !== "";

  const recordedAmount = Number(amount);

  const chargeAmount =
    hasRecordedAmount && Number.isFinite(recordedAmount)
      ? Math.max(0, recordedAmount)
      : isAdminGrant
        ? 0
        : Math.max(0, Number(feature.yearlyPrice || 0));

  /*
   * Any prior row? (active, expired or deactivated - the unique index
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
   * the future, the new year starts where it ends - no lost days.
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
          source = $9,
          "adminNote" = $10,
          "updatedAt" = $11
        WHERE id = $1 AND "tenantId" = $2
      `,
      [
        existing.id,
        tenantId,
        startedAt.toISOString(),
        expiresAt.toISOString(),
        chargeAmount,
        paymentType,
        paymentRef,
        activatedBy,
        effectiveSource,
        adminNote,
        now.toISOString(),
      ],
    );

    if (!client) await syncTenantFeatureCache(tenantId);

    return {
      ok: true,
      renewed: true,
      activation: {
        id: existing.id,
        featureKey,
        startedAt: startedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        amount: chargeAmount,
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
        source, "adminNote",
        "createdAt", "updatedAt"
      )
      VALUES ($1, $2, $3, 'active', $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
    `,
    [
      id,
      tenantId,
      featureKey,
      startedAt.toISOString(),
      expiresAt.toISOString(),
      chargeAmount,
      paymentType,
      paymentRef,
      activatedBy,
      effectiveSource,
      adminNote,
      now.toISOString(),
    ],
  );

  if (!client) await syncTenantFeatureCache(tenantId);

  return {
    ok: true,
    activation: {
      id,
      featureKey,
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      amount: chargeAmount,
    },
  };
}

/**
 * Turn a feature off at the tenant's request. The row is kept with
 * status 'deactivated' so history (and renewal) stays available.
 *
 * Rows granted by a platform admin are locked: the tenant manages
 * what it paid for, the platform controls what it granted. Admins
 * revoke those through revokeFeature instead.
 */
export async function deactivateFeature(
  tenantId,
  featureKey,
  { byAdmin = false, client = null } = {},
) {
  if (isBaseFeature(featureKey)) {
    return { ok: false, error: "Customer Login is always included" };
  }

  /*
   * Refuse to switch off a feature others depend on. Deactivating
   * `customers` while Membership is live would leave the tenant paying
   * for a membership it can no longer service, with no warning - the
   * forward prerequisite check can't help because each activation is
   * individually valid. Naming the blockers keeps the message actionable.
   */
  const active = await getActiveFeatures(tenantId);

  const dependents = Object.keys(FEATURES).filter((key) => {
    if (!active.includes(key)) return false;

    return getRequiredFeatureKeys(key).includes(featureKey);
  });

  if (dependents.length) {
    const labels = dependents.map(
      (key) => FEATURES[key]?.label || key,
    );

    return {
      ok: false,
      error: `Turn off ${labels.join(" and ")} first - ${
        dependents.length === 1 ? "it depends" : "they depend"
      } on ${FEATURES[featureKey]?.label || featureKey}.`,
    };
  }

  await ensureSchema();

  const db = client || getDb();

  const { rowCount } = await db.query(
    `
      UPDATE feature_activations
      SET status = 'deactivated', "updatedAt" = $3
      WHERE "tenantId" = $1
        AND "featureKey" = $2
        AND status = 'active'
        AND ($4::boolean = true OR source <> 'admin')
    `,
    [tenantId, featureKey, new Date().toISOString(), byAdmin],
  );

  if (!rowCount) {
    return { ok: false, error: "Feature is not active" };
  }

  if (!client) await syncTenantFeatureCache(tenantId);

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
 * Guard used by API routes - mirrors the previous requireModule
 * response shape so callers don't change.
 */
export async function tenantHasFeature(tenantId, featureKey) {
  const features = await getActiveFeatures(tenantId);

  return features.includes(featureKey);
}

/* =========================================================
   PLATFORM ADMIN - CATALOG MANAGEMENT
   ========================================================= */

/**
 * Catalog plus adoption stats, for /platform/features.
 *
 * `activeTenants` counts tenants currently holding the feature;
 * `adminGranted` counts those whose activation came from the platform
 * rather than the tenant's own purchase.
 */
export async function getPlatformFeatureCatalog() {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        f.key,
        f.label,
        f.description,
        f.icon,
        f."yearlyPrice",
        f.status,
        f."isBase",
        f."sortOrder",
        f."productLimit",
        f."categoryLimit",
        f."imageLimit",
        f."updatedAt",
        COUNT(fa.id) FILTER (WHERE fa.status = 'active')::integer
          AS "activeTenants",
        COUNT(fa.id) FILTER (WHERE fa.status = 'active' AND fa.source = 'admin')::integer
          AS "adminGranted",
        COUNT(fa.id) FILTER (WHERE fa.status = 'expired')::integer
          AS "expiredTenants"
      FROM features f
      LEFT JOIN feature_activations fa
        ON fa."featureKey" = f.key
      GROUP BY f.key
      ORDER BY f."sortOrder" ASC, f.key ASC
    `,
  );

  if (!rows.length) {
    const catalog = await getFeatureCatalog();

    return catalog.map((feature) => ({
      ...feature,
      activeTenants: 0,
      adminGranted: 0,
      expiredTenants: 0,
    }));
  }

  return rows.map((row) => ({
    ...mapFeatureRow(row),
    activeTenants: Number(row.activeTenants || 0),
    adminGranted: Number(row.adminGranted || 0),
    expiredTenants: Number(row.expiredTenants || 0),
  }));
}

/**
 * Edit a feature's admin-owned fields. Price and availability are
 * handled by their own action so the audit log reads clearly.
 *
 * Base features ignore the price - customerLogin is always free.
 */
export async function updateFeature(
  featureKey,
  { label, description, icon, yearlyPrice, sortOrder, productLimit, categoryLimit, imageLimit },
) {
  const feature = await getFeatureRecord(featureKey);

  if (!feature) {
    return { ok: false, error: "Unknown feature" };
  }

  const db = getDb();

  const updates = [];
  const values = [];

  let index = 1;

  const push = (column, value) => {
    updates.push(`${column} = $${index}`);

    values.push(value);

    index++;
  };

  if (label !== undefined && String(label).trim()) {
    push("label", String(label).trim());
  }

  if (description !== undefined) {
    push("description", String(description).trim() || null);
  }

  if (icon !== undefined) {
    push("icon", String(icon).trim() || null);
  }

  /*
   * The base feature is always free, so a submitted price is ignored
   * rather than rejected - the admin UI shows the field as locked, so
   * hitting Save with only a price should not look like a failure.
   * But if the price was the *only* field sent, the update is a
   * deliberate no-op: return the feature unchanged instead of an
   * "No fields to update" error.
   */
  if (yearlyPrice !== undefined && feature.isBase) {
    if (
      label === undefined &&
      description === undefined &&
      icon === undefined &&
      sortOrder === undefined
    ) {
      return { ok: true, feature };
    }
  }

  if (yearlyPrice !== undefined && !feature.isBase) {
    const price = Number(yearlyPrice);

    if (!Number.isFinite(price) || price < 0) {
      return { ok: false, error: "Price must be a number of 0 or more." };
    }

    push('"yearlyPrice"', price);
  }

  if (sortOrder !== undefined) {
    const order = Number(sortOrder);

    if (Number.isFinite(order)) push('"sortOrder"', Math.trunc(order));
  }

  /*
   * Admin-owned catalog caps. Blank / null means unlimited, which is a
   * meaningful value - not "leave unchanged" - so the UI sends an empty
   * field deliberately.
   */
  for (const [column, value] of [
    ["productLimit", productLimit],
    ["categoryLimit", categoryLimit],
    ["imageLimit", imageLimit],
  ]) {
    if (value === undefined) continue;

    if (value === null || String(value).trim() === "") {
      push(`"${column}"`, null);
      continue;
    }

    const limit = Number(value);

    if (!Number.isFinite(limit) || limit < 0) {
      return {
        ok: false,
        error: "Limits must be 0 or more, or blank for unlimited.",
      };
    }

    push(`"${column}"`, Math.trunc(limit));
  }

  if (!updates.length) {
    return { ok: false, error: "No fields to update." };
  }

  updates.push('"updatedAt" = NOW()::text');

  values.push(featureKey);

  const { rows } = await db.query(
    `
      UPDATE features
      SET ${updates.join(", ")}
      WHERE key = $${index}
      RETURNING
        key, label, description, icon,
        "yearlyPrice", status, "isBase", "sortOrder",
        "productLimit", "categoryLimit", "imageLimit", "updatedAt"
    `,
    values,
  );

  if (!rows[0]) {
    return { ok: false, error: "Feature row not found." };
  }

  return { ok: true, feature: mapFeatureRow(rows[0]) };
}

/**
 * Set global availability.
 *
 *   available - in the marketplace
 *   hidden    - not purchasable; existing activations keep working
 *   disabled  - global kill switch, off for every tenant right now
 *
 * The base feature can never be disabled. When a feature is disabled
 * or re-enabled the tenants.enabledModules mirror is re-synced for
 * every affected tenant so the sidebar matches immediately.
 */
export async function setFeatureAvailability(featureKey, status) {
  if (!FEATURE_STATUSES.includes(status)) {
    return { ok: false, error: "Status must be available, hidden or disabled." };
  }

  const feature = await getFeatureRecord(featureKey);

  if (!feature) {
    return { ok: false, error: "Unknown feature" };
  }

  if (feature.isBase && status === "disabled") {
    return { ok: false, error: "Customer Login is always included and cannot be disabled." };
  }

  const db = getDb();

  const { rows } = await db.query(
    `
      UPDATE features
      SET status = $2, "updatedAt" = NOW()::text
      WHERE key = $1
      RETURNING key, label, status
    `,
    [featureKey, status],
  );

  /*
   * Re-sync the mirror for tenants holding this feature. Bounded to
   * the active ones - an expired/deactivated row doesn't affect the
   * sidebar, and this runs inside a platform action where a short
   * pause is acceptable.
   */
  const { rows: affected } = await db.query(
    `
      SELECT DISTINCT "tenantId"
      FROM feature_activations
      WHERE "featureKey" = $1
        AND status = 'active'
    `,
    [featureKey],
  );

  for (const row of affected) {
    try {
      await syncTenantFeatureCache(row.tenantId);
    } catch (error) {
      console.error(`Feature cache re-sync failed for ${row.tenantId}:`, error);
    }
  }

  return { ok: true, feature: rows[0], affectedTenants: affected.length };
}

/**
 * Platform grant / revoke for one tenant. Thin wrappers over the
 * engine so the platform route stays a dispatcher.
 *
 * A grant always needs payment proof, because granting IS how a
 * payment becomes access. Two accepted forms:
 *
 *   paid  - a UTR/reference plus the amount received. The normal case
 *           when the admin collected the money themselves.
 *   comp  - a deliberate no-cost grant (partner, test account). Records
 *           amount 0 and REQUIRES a note explaining why, so the audit
 *           log distinguishes a comp from a payment.
 *
 * There is no silent zero-amount grant: an admin who has neither a
 * reference nor a reason is refusing to say what the grant is.
 */
export async function grantFeature({
  tenantId,
  featureKey,
  adminId,
  adminNote = null,
  amount = null,
  paymentRef = null,
  isComp = false,
}) {
  const ref = paymentRef ? String(paymentRef).trim() : "";
  const note = adminNote ? String(adminNote).trim() : "";

  if (isComp) {
    if (!note) {
      return {
        ok: false,
        error: "A comp needs a note explaining why no payment was taken.",
      };
    }

    return activateFeature({
      tenantId,
      featureKey,
      paymentType: "comp",
      paymentRef: null,
      activatedBy: adminId || null,
      source: "admin",
      adminNote: note,
      amount: 0,
    });
  }

  if (!ref) {
    return {
      ok: false,
      error:
        "A payment reference (UPI UTR / transaction ID) is required, or mark this as a comp with a note.",
    };
  }

  const feature = await getFeatureRecord(featureKey);

  if (!feature) {
    return { ok: false, error: "Unknown feature" };
  }

  /*
   * The admin may record a discount or a partial payment, so the amount
   * is whatever was collected. Only fall back to the catalog price when
   * no amount was supplied at all.
   *
   * The explicit null/undefined/"" test matters: Number(null) and
   * Number("") are both 0, not NaN, so a "no amount given" would be
   * read as a zero-amount payment and silently book a free grant.
   */
  const hasRecordedAmount =
    amount !== null && amount !== undefined && String(amount).trim() !== "";

  const recorded = Number(amount);

  const chargeAmount =
    hasRecordedAmount && Number.isFinite(recorded) && recorded >= 0
      ? recorded
      : Math.max(0, Number(feature.yearlyPrice || 0));

  return activateFeature({
    tenantId,
    featureKey,
    paymentType: "admin-manual",
    paymentRef: ref,
    activatedBy: adminId || null,
    source: "admin",
    adminNote: note || null,
    amount: chargeAmount,
  });
}

export async function revokeFeature({ tenantId, featureKey }) {
  return deactivateFeature(tenantId, featureKey, { byAdmin: true });
}

export { getFeatureLabel, BASE_FEATURE_KEY, FEATURE_STATUSES };
