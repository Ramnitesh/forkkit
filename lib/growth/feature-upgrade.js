import { CATALOG_250_KEY, FEATURES, UNLIMITED_CATALOG_KEY } from "../business/modules";

export const FEATURE_UPGRADE_PATH = "/business/features";
export const FEATURE_UPGRADE_KEYS_PARAM = "features";
export const FEATURE_UPGRADE_CHECKOUT_PARAM = "checkout";
/* Opens a feature's "How it helps" panel directly on the Features page. */
export const FEATURE_DETAILS_PARAM = "feature";

function normalizeKeys(featureKeys) {
  const values = Array.isArray(featureKeys) ? featureKeys : [featureKeys];

  return values.reduce((keys, value) => {
    if (typeof value !== "string") return keys;

    value.split(",").forEach((part) => {
      const key = part.trim();

      if (FEATURES[key] && !keys.includes(key)) keys.push(key);
    });

    return keys;
  }, []);
}

export function featureUpgradeHref(featureKeys, { checkout = true } = {}) {
  const keys = normalizeKeys(featureKeys);

  if (!keys.length) return FEATURE_UPGRADE_PATH;

  const params = new URLSearchParams();

  params.set(FEATURE_UPGRADE_KEYS_PARAM, keys.join(","));

  if (checkout) params.set(FEATURE_UPGRADE_CHECKOUT_PARAM, "1");

  return `${FEATURE_UPGRADE_PATH}?${params.toString()}`;
}

/** Link that lands on Features with one feature's details modal already open. */
export function featureDetailsHref(featureKey) {
  const keys = normalizeKeys(featureKey);

  if (!keys.length) return FEATURE_UPGRADE_PATH;

  const params = new URLSearchParams();
  params.set(FEATURE_DETAILS_PARAM, keys[0]);

  return `${FEATURE_UPGRADE_PATH}?${params.toString()}`;
}

export function resolveUpgradeFeatureKeys(featureKeys, activeKeys = []) {
  const active = new Set(Array.isArray(activeKeys) ? activeKeys : []);
  const resolved = [];

  function add(key) {
    if (!FEATURES[key] || active.has(key) || resolved.includes(key)) return;

    if (FEATURES[key].requires) add(FEATURES[key].requires);

    resolved.push(key);
  }

  normalizeKeys(featureKeys).forEach(add);

  return resolved;
}

export function consumeUpgradeParams(searchParams) {
  const params = new URLSearchParams(searchParams.toString());

  params.delete(FEATURE_UPGRADE_KEYS_PARAM);
  params.delete(FEATURE_UPGRADE_CHECKOUT_PARAM);

  const query = params.toString();

  return query ? `${FEATURE_UPGRADE_PATH}?${query}` : FEATURE_UPGRADE_PATH;
}

export function nextCatalogFeatureKey(currentFeatureKey) {
  if (currentFeatureKey === UNLIMITED_CATALOG_KEY) return null;

  if (currentFeatureKey === CATALOG_250_KEY) return UNLIMITED_CATALOG_KEY;

  return CATALOG_250_KEY;
}
