import { getActiveFeatures } from "./features";
import { CATALOG_250_KEY, UNLIMITED_CATALOG_KEY } from "./modules";
import { getFeatureRecord } from "./features";

/**
 * Per-tenant catalog entitlement, resolved from active features.
 * Returns { tier, featureKey, productLimit, categoryLimit, imageLimit }.
 */
function normalizeLimit(value) {
  if (value === null || value === undefined || value === "") return null;

  const n = Number(value);

  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
}

export const FREE_CATEGORY_LIMIT = 3;
export const FREE_PRODUCT_LIMIT = 10;
export const FREE_IMAGE_LIMIT_PER_PRODUCT = 1;

/**
 * Resolve the effective catalog tier for a tenant.
 *
 * The logic, in priority order:
 *   1️⃣ If the tenant has `unlimitedCatalog` active → "unlimited"
 *   2️⃣ Else if the tenant has `catalog250` active → "250"
 *   3️⃣ Else → free plan limits
 *
 * In every case the per‑feature limits from the features table are
 * used. A null / missing limit value means "unlimited".
 *
 * @param {string} tenantId
 * @returns {{ tier: "free"|"unlimited"|"250", featureKey: string|null,
 *           productLimit: number|null, categoryLimit: number|null,
 *           imageLimit: number|null }}
 */
export async function getCatalogEntitlement(tenantId) {
  const active = await getActiveFeatures(tenantId);

  let tier;
  let featureKey;

  if (active.includes(UNLIMITED_CATALOG_KEY)) {
    tier = "unlimited";
    featureKey = UNLIMITED_CATALOG_KEY;
  } else if (active.includes(CATALOG_250_KEY)) {
    tier = "250";
    featureKey = CATALOG_250_KEY;
  } else {
    tier = "free";
    featureKey = null;
  }

  if (!featureKey) {
    return {
      tier,
      featureKey: null,
      productLimit: FREE_PRODUCT_LIMIT,
      categoryLimit: FREE_CATEGORY_LIMIT,
      imageLimit: FREE_IMAGE_LIMIT_PER_PRODUCT,
    };
  }

  const feature = await getFeatureRecord(featureKey);

  return {
    tier,
    featureKey,
    productLimit: normalizeLimit(feature?.productLimit),
    categoryLimit: normalizeLimit(feature?.categoryLimit),
    imageLimit: normalizeLimit(feature?.imageLimit),
  };
}

/**
 * Shortcuts used by API routes and client pages.
 */
export async function getProductLimit(tenantId) {
  return (await getCatalogEntitlement(tenantId)).productLimit;
}

export async function getCategoryLimit(tenantId) {
  return (await getCatalogEntitlement(tenantId)).categoryLimit;
}

export async function getImageLimit(tenantId) {
  return (await getCatalogEntitlement(tenantId)).imageLimit;
}

/**
 * True when the tenant's effective catalog tier is "free".
 * This is used by the orders page and other places that previously
 * relied on a boolean `storefrontPro` flag.
 */
export async function isFreeTenant(tenantId) {
  const { tier } = await getCatalogEntitlement(tenantId);
  return tier === "free";
}

/**
 * Convenient alias: returns the same boolean that the old
 * `tenant.storefrontPro` / `tenantHasStorefrontPro` checked for
 * compatibility purposes. Returns `true` exactly when the tenant
 * does NOT have access to the premium storefront or the catalog
 * tiers.
 */
export async function isStorefrontProLegacy(tenantId) {
  const { tier } = await getCatalogEntitlement(tenantId);
  return tier === "free";
}

export default { getCatalogEntitlement, getProductLimit, getCategoryLimit, getImageLimit, isFreeTenant, isStorefrontProLegacy };