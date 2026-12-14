/*
 * The feature catalog: what exists, what it costs and what it requires.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { FEATURES, getFeatureCatalog as getSeedCatalog, isBaseFeature } from "../business/modules.js";

/** Map a `features` row to the shape the UI expects. */
export function mapFeatureRow(row) {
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
 * Falls back to the lib/business/modules.js constant (with default prices and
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
 * Feature keys that `featureKey` needs switched on before it can be used.
 *
 * Declared as `requires` in the lib/business/modules.js catalog (see customerWallet
 * and membership, which both need customerLogin's customer directory to
 * attach a balance or a plan to). Returns [] for features with no
 * dependency, so callers can iterate unconditionally.
 */
export function getRequiredFeatureKeys(featureKey) {
  const requires = FEATURES[featureKey]?.requires;

  return requires ? [requires] : [];
}
