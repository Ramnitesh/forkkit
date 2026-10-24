/*
 * Per-industry storefront display settings.
 *
 * A product's "type" column means different things to different
 * businesses - restaurants track Veg/Non-Veg, salons track
 * Men/Women/Unisex, while shops and hotels have no such attribute at
 * all. The storefront must therefore decide whether to show (and let
 * customers filter by) that attribute per *industry*, not with a
 * hard-coded `!isSalon` check.
 *
 * These helpers are pure and shared by the server routes and the client
 * storefront. The business can override the defaults from
 * Settings → Store (see tenants.storefrontSettings); the resolved shape
 * is always `{ diet, gender }` booleans.
 */

/* Templates/industries that offer a food diet attribute. */
const FOOD_KEYS = new Set([
  "restaurant",
  "cafe",
  "bakery",
  "tiffin",
  "tiffin-service",
  "tiffin_service",
  "cloud-kitchen",
  "cloud_kitchen",
  "ice-cream",
  "ice_cream",
  "fresh_market",
  "home_baker",
]);

/*
 * Templates/industries that offer a gender attribute. Only human beauty
 * services have a meaningful "Men / Women" distinction - pet grooming,
 * gyms, laundry, coworking and stays do not, so they must not show the
 * filter.
 */
const BEAUTY_KEYS = new Set(["salon", "spa"]);

/**
 * Classify a tenant as "food", "beauty" or "general" from its industry
 * (preferred) or storefront template.
 */
export function getStorefrontNature(tenant) {
  const keys = [tenant?.industry, tenant?.template]
    .map((value) => String(value || "").toLowerCase())
    .filter(Boolean);

  if (keys.some((key) => FOOD_KEYS.has(key))) return "food";

  if (keys.some((key) => BEAUTY_KEYS.has(key))) return "beauty";

  return "general";
}

/**
 * Default display flags for a tenant, before any business override.
 * Food → diet markers; beauty → gender markers; everyone else neither.
 */
export function getDefaultStorefrontSettings(tenant) {
  const nature = getStorefrontNature(tenant);

  return {
    diet: nature === "food",
    gender: nature === "beauty",
  };
}

/**
 * Resolve the effective flags: the business override when a boolean is
 * present, otherwise the per-industry default. Idempotent, so a payload
 * that already carries resolved flags re-resolves to the same values.
 */
export function resolveStorefrontSettings(tenant) {
  const defaults = getDefaultStorefrontSettings(tenant);

  const stored = tenant?.storefrontSettings;

  if (!stored || typeof stored !== "object") return defaults;

  return {
    diet: stored.diet === undefined ? defaults.diet : stored.diet === true,
    gender:
      stored.gender === undefined ? defaults.gender : stored.gender === true,
  };
}

/** Sanitise a client-supplied override down to the two known booleans. */
export function normalizeStorefrontSettings(input) {
  if (!input || typeof input !== "object") return null;

  const out = {};

  if (Object.prototype.hasOwnProperty.call(input, "diet")) {
    out.diet = input.diet === true;
  }

  if (Object.prototype.hasOwnProperty.call(input, "gender")) {
    out.gender = input.gender === true;
  }

  return out;
}

/** True when the storefront should show (and filter by) diet markers. */
export function storefrontShowsDiet(tenant) {
  return resolveStorefrontSettings(tenant).diet;
}

/** True when the storefront should show (and filter by) gender markers. */
export function storefrontShowsGender(tenant) {
  return resolveStorefrontSettings(tenant).gender;
}
