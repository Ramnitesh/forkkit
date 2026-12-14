/*
 * Platform admin changes to the catalog: adoption counts, edits and
 * availability.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { FEATURE_STATUSES } from "../business/modules.js";
import { mapFeatureRow, getFeatureCatalog, getFeatureRecord } from "./feature-catalog.js";
import { syncTenantFeatureCache } from "./feature-access.js";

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
