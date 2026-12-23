/*
 * Per-industry storefront product-label settings.
 *
 * A product's "type" column means different things to different
 * businesses - restaurants track Veg/Non-Veg, salons track
 * Men/Women/Unisex, while shops and hotels may carry a custom label of
 * their own. The storefront must therefore decide whether to show (and
 * let customers filter by) that attribute per *industry*, not with a
 * hard-coded `!isSalon` check.
 *
 * The resolved shape is a single "product label":
 *
 *   {
 *     kind:    "diet" | "gender",   // which built-in values the label maps to
 *     enabled: boolean,             // visible on add/edit + filter + products
 *     title:   "Diet" | "Gender",   // field title in the add/edit screen
 *     labels:  [string, string],    // display names of the two options
 *   }
 *
 * The underlying product data never changes: values stay `veg/nonveg`
 * (diet) or `men/women/unisex` (gender) in the `products.diet` column.
 * A store only customises the two display names and the visibility, so
 * the storefront filter shows up to two label chips plus a fixed "All"
 * chip.
 *
 * Defaults come from the business type at signup (and when the admin
 * changes a store's type, which clears the stored override):
 *
 *   - food industries        -> Veg/Non-Veg, enabled
 *   - salon/spa/pet grooming -> Men/Women,   enabled
 *   - hotel/guest house      -> Veg/Non-Veg, enabled (food menu)
 *   - retail industries      -> Men/Women,   disabled (opt in from settings)
 *   - everything else        -> Veg/Non-Veg style custom label, disabled
 *
 * These helpers are pure and shared by the server routes and the client
 * storefront. The business can override the defaults from Settings →
 * Store (see tenants.storefrontSettings.productLabel).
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
 * Templates/industries that offer a gender attribute. Human beauty
 * services (and pet grooming, whose add/edit screen already uses it)
 * have a meaningful "Men / Women" distinction.
 */
const SERVICE_KEYS = new Set(["salon", "spa", "pet-grooming", "pet_grooming"]);

/*
 * Retail industries where a Men / Women attribute makes sense (clothing,
 * boutiques and the rest of the retail group). Disabled by default -
 * the store opts in from Settings → Storefront look.
 */
const RETAIL_KEYS = new Set([
  "florist",
  "florist_shop",
  "boutique",
  "local-shop",
  "local_shop",
  "medical-shop",
  "gift-shop",
  "gift_shop",
  "home-decor",
  "home_decor",
  "stationery",
  "retail",
]);

/* The free-text "Other" industry never gets a built-in label. */
const CUSTOM_INDUSTRY_KEY = "other";

/*
 * Hotels and guest houses sell a food menu alongside their rooms, so the
 * diet label is on by default for them. It only ever marks the food menu
 * (rooms are not products), and the business can still switch it off.
 */
const STAY_KEYS = new Set(["hotel", "guest-house", "guest_house"]);

const DEFAULT_LABELS = {
  diet: ["Veg", "Non-Veg"],
  gender: ["Men", "Women"],
};

const VALUE_SETS = {
  diet: ["veg", "nonveg"],
  gender: ["men", "women"],
};

const lower = (value) => String(value || "").trim().toLowerCase();

/**
 * Classify a tenant as "food", "beauty" or "general" from its industry
 * (preferred) or storefront template. Kept for existing call sites.
 */
export function getStorefrontNature(tenant) {
  const keys = [tenant?.industry, tenant?.template]
    .map(lower)
    .filter(Boolean);

  if (keys.some((key) => FOOD_KEYS.has(key))) return "food";

  if (keys.some((key) => SERVICE_KEYS.has(key))) return "beauty";

  return "general";
}

/**
 * Which built-in value set backs this tenant's product label.
 * The industry is authoritative when present (it decides the template
 * at signup and on an admin type change, so the two agree); legacy
 * tenants without an industry are classified by template.
 */
export function getProductLabelKind(tenant) {
  const industry = lower(tenant?.industry);

  if (industry) {
    if (FOOD_KEYS.has(industry)) return "diet";
    if (SERVICE_KEYS.has(industry)) return "gender";
    if (industry === CUSTOM_INDUSTRY_KEY) return "diet";
    if (RETAIL_KEYS.has(industry)) return "gender";
    return "diet";
  }

  const template = lower(tenant?.template);

  if (SERVICE_KEYS.has(template)) return "gender";
  if (RETAIL_KEYS.has(template)) return "gender";
  return "diet";
}

/** Is a label enabled by default for this business type? */
function isLabelDefaultEnabled(tenant) {
  const keys = [tenant?.industry, tenant?.template]
    .map(lower)
    .filter(Boolean);

  return keys.some(
    (key) => FOOD_KEYS.has(key) || SERVICE_KEYS.has(key) || STAY_KEYS.has(key),
  );
}

/**
 * Resolve the effective product label: business override when present,
 * per-industry defaults otherwise. Idempotent.
 */
export function resolveProductLabel(tenant) {
  const kind = getProductLabelKind(tenant);
  const enabledDefault = isLabelDefaultEnabled(tenant);

  const stored = tenant?.storefrontSettings;
  const storedLabel =
    stored && typeof stored === "object" && stored.productLabel && typeof stored.productLabel === "object"
      ? stored.productLabel
      : null;

  let enabled;

  if (storedLabel && storedLabel.enabled !== undefined) {
    enabled = storedLabel.enabled === true;
  } else if (stored && typeof stored === "object") {
    /*
     * Legacy shape: independent `{ diet, gender }` booleans written
     * before the label model existed. Interpret them against the
     * tenant's kind; anything else falls back to the default.
     */
    const legacy = kind === "gender" ? stored.gender : stored.diet;

    enabled = legacy === undefined ? enabledDefault : legacy === true;
  } else {
    enabled = enabledDefault;
  }

  const labels = sanitizeLabels(storedLabel?.labels) || DEFAULT_LABELS[kind].slice();

  return {
    kind,
    enabled,
    title: kind === "gender" ? "Gender" : "Diet",
    labels,
    values: VALUE_SETS[kind].slice(),
    options: VALUE_SETS[kind].map((value, index) => ({
      value,
      label: labels[index],
    })),
    third:
      kind === "gender" ? { value: "unisex", label: "Unisex" } : null,
  };
}

/** Trim/validate the two custom option names; null when unusable. */
function sanitizeLabels(labels) {
  if (!Array.isArray(labels)) return null;

  const cleaned = labels
    .slice(0, 2)
    .map((label) => String(label || "").trim().slice(0, 24));

  if (cleaned.length < 2 || !cleaned[0] || !cleaned[1]) return null;

  return cleaned;
}

/**
 * Default display flags for a tenant, before any business override.
 * Kept for callers that only need the two booleans.
 */
export function getDefaultStorefrontSettings(tenant) {
  const label = resolveProductLabel({ ...tenant, storefrontSettings: null });

  return {
    diet: label.enabled && label.kind === "diet",
    gender: label.enabled && label.kind === "gender",
  };
}

/**
 * Resolve the effective flags: the business override when present,
 * otherwise the per-industry default. The booleans are derived from the
 * single label so the two can never disagree.
 */
export function resolveStorefrontSettings(tenant) {
  const label = resolveProductLabel(tenant);

  return {
    diet: label.enabled && label.kind === "diet",
    gender: label.enabled && label.kind === "gender",
  };
}

/**
 * Sanitise a client-supplied override. New shape wins:
 * `{ productLabel: { enabled, labels } }`. A legacy `{ diet, gender }`
 * payload with no productLabel is preserved as-is so an older settings
 * screen (or an untouched store) does not silently lose its opt-out.
 */
export function normalizeStorefrontSettings(input) {
  if (!input || typeof input !== "object") return null;

  const out = {};

  /*
   * Variant price overrides stay alongside the label config instead of
   * being dropped by the productLabel early return below.
   */
  if (Object.prototype.hasOwnProperty.call(input, "hideVariantPriceDelta")) {
    out.hideVariantPriceDelta = input.hideVariantPriceDelta === true;
  }

  if (input.productLabel && typeof input.productLabel === "object") {
    const label = { enabled: input.productLabel.enabled === true };

    const labels = sanitizeLabels(input.productLabel.labels);

    if (labels) label.labels = labels;

    out.productLabel = label;

    return out;
  }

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

/**
 * Variant option labels normally show their price delta, e.g. "Large (+₹200)".
 * Stores can opt out; unset means the price stays visible for every store,
 * including existing ones.
 */
export function storefrontShowsVariantPriceDelta(tenant) {
  return tenant?.storefrontSettings?.hideVariantPriceDelta !== true;
}
