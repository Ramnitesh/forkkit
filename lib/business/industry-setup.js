/*
 * Industry-specific signup configuration.
 *
 * One entry per public industry (lib/business/industries.js). This is the single
 * source of truth for:
 *   - which group an industry belongs to (the six industry groups plus the
 *     free-text "Other" choice the signup UI is organised by),
 *   - the storefront template slug the industry maps to,
 *   - the extra "setup" questions asked on signup, and
 *   - the features an industry typically activates (recommendations only;
 *     nothing is granted automatically).
 *
 * Server-safe: no React or DB imports, so both the signup API routes and
 * the client signup page can import it. Icons live in the UI layer - the
 * industry emoji already in lib/business/industries.js is enough for the picker.
 */

import { INDUSTRIES, getIndustry } from "./industries.js";
import { getTemplateForIndustry } from "../storefront/templates.js";

/** The industry groups used across the product. */
export const INDUSTRY_GROUPS = [
  { key: "food", label: "Food & Beverage", blurb: "Restaurants, cafés, bakeries" },
  { key: "retail", label: "Retail & Lifestyle", blurb: "Shops, boutiques, florists" },
  { key: "beauty", label: "Beauty & Personal Care", blurb: "Salons and spas" },
  { key: "health", label: "Health & Fitness", blurb: "Gyms, fitness, grooming" },
  { key: "spaces", label: "Spaces & Accommodation", blurb: "Hotels, guest houses, coworking" },
  { key: "everyday", label: "Local Services", blurb: "Laundry and everyday services" },
  { key: "other", label: "Other", blurb: "Not listed? Add your own" },
];

export const INDUSTRY_GROUP_KEYS = INDUSTRY_GROUPS.map((group) => group.key);

/**
 * Slug for the free-text "Other" choice. It behaves like any other industry
 * (validates server-side, stores on the tenant, resolves a template) but has
 * no public landing page in lib/business/industries.js - the visitor's own words are
 * captured in `industrySetup.businessType` instead.
 */
export const CUSTOM_INDUSTRY_SLUG = "other";

/*
 * Per-industry presentation config.
 *
 * Curated industries deliberately have no `fields`: their onboarding
 * questions were stored but never used by the product. The only field still
 * collected is `other.businessType`, which labels a custom business type.
 * `recommendedFeatures` powers Features page suggestions (never granted).
 */
export const INDUSTRY_SETUP = {
  /* ---------------------------- Food & Beverage ---------------------------- */

  bakery: {
    group: "food",
    color: "#a0522d",
    tint: "#fdf6ec",
    recommendedFeatures: ["customers", "customerLogin", "invoices", "teams", "biometricAttendance"],
  },

  restaurant: {
    group: "food",
    color: "#b91c1c",
    tint: "#fef2f2",
    recommendedFeatures: ["customers", "customerLogin", "invoices", "bookings", "teams", "biometricAttendance"],
  },

  cafe: {
    group: "food",
    color: "#ca8a04",
    tint: "#fffbeb",
    recommendedFeatures: ["customers", "customerLogin", "invoices", "teams", "biometricAttendance"],
  },

  "tiffin-service": {
    group: "food",
    color: "#065f46",
    tint: "#ecfdf5",
    recommendedFeatures: ["customers", "customerLogin"],
  },

  "cloud-kitchen": {
    group: "food",
    color: "#0f766e",
    tint: "#f0fdfa",
    recommendedFeatures: ["customers", "customerLogin", "invoices", "teams", "biometricAttendance"],
  },

  "ice-cream": {
    group: "food",
    color: "#fb923c",
    tint: "#fff7ed",
    recommendedFeatures: ["customers", "customerLogin"],
  },

  /* --------------------------- Retail & Lifestyle -------------------------- */

  florist: {
    group: "retail",
    color: "#be185d",
    tint: "#fce7f3",
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  boutique: {
    group: "retail",
    color: "#7c3aed",
    tint: "#faf5ff",
    recommendedFeatures: ["customers", "customerLogin", "inventory", "teams", "biometricAttendance"],
  },

  "local-shop": {
    group: "retail",
    color: "#0f766e",
    tint: "#f0fdfa",
    recommendedFeatures: ["customers", "customerLogin", "inventory", "teams", "biometricAttendance"],
  },

  "medical-shop": {
    group: "retail",
    color: "#059669",
    tint: "#ecfdf5",
    recommendedFeatures: ["customers", "customerLogin", "inventory", "invoices", "teams", "biometricAttendance"],
  },

  "gift-shop": {
    group: "retail",
    color: "#c2410c",
    tint: "#fff7ed",
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  "home-decor": {
    group: "retail",
    color: "#b45309",
    tint: "#fffbeb",
    recommendedFeatures: ["customers", "customerLogin"],
  },

  stationery: {
    group: "retail",
    color: "#1e3a8a",
    tint: "#eff6ff",
    recommendedFeatures: ["customers", "customerLogin", "inventory"],
  },

  /* ------------------------ Beauty & Personal Care ------------------------- */

  salon: {
    group: "beauty",
    color: "#7e22ce",
    tint: "#faf5ff",
    recommendedFeatures: ["customers", "customerLogin", "bookings", "teams", "biometricAttendance"],
  },

  spa: {
    group: "beauty",
    color: "#0f766e",
    tint: "#f0fdfa",
    recommendedFeatures: ["customers", "customerLogin", "bookings", "teams", "biometricAttendance"],
  },

  /* ---------------------------- Health & Fitness --------------------------- */

  "pet-grooming": {
    group: "health",
    color: "#7c2d12",
    tint: "#fffbeb",
    recommendedFeatures: ["customers", "customerLogin", "bookings", "teams", "biometricAttendance"],
  },

  clinic: {
    group: "health",
    color: "#0e7490",
    tint: "#ecfeff",
    recommendedFeatures: ["customers", "customerLogin", "bookings", "invoices", "teams", "biometricAttendance"],
  },

  gym: {
    group: "health",
    color: "#dc2626",
    tint: "#fff5f5",
    recommendedFeatures: ["customers", "customerLogin", "membership", "teams", "biometricAttendance"],
  },

  /* ------------------------ Spaces & Accommodation ------------------------- */

  hotel: {
    group: "spaces",
    color: "#1e293b",
    tint: "#f8fafc",
    recommendedFeatures: ["customers", "customerLogin", "bookings", "membership", "teams", "biometricAttendance"],
  },

  "guest-house": {
    group: "spaces",
    color: "#7c2d12",
    tint: "#fffbeb",
    recommendedFeatures: ["customers", "customerLogin", "bookings", "teams", "biometricAttendance"],
  },

  coworking: {
    group: "spaces",
    color: "#4f46e5",
    tint: "#eef2ff",
    recommendedFeatures: ["customers", "customerLogin", "bookings", "membership", "teams", "biometricAttendance"],
  },

  /* --------------------------- Local Services ------------------------------ */

  laundry: {
    group: "everyday",
    color: "#15803d",
    tint: "#f0fdf4",
    recommendedFeatures: ["customers", "customerLogin", "invoices", "teams", "biometricAttendance"],
  },

  /* -------------------------------- Other ------------------------------- */

  /*
   * The catch-all for businesses that are not in the public registry. The
   * single `businessType` field is required at signup (both the client and
   * the signup API enforce it) - it is the label the business gets instead
   * of a curated industry name.
   */
  other: {
    group: "other",
    color: "#475569",
    tint: "#f1f5f9",
    customIndustry: true,
    setupTitle: "Tell us about your business",
    setupDescription: "Add your business type so we can label your storefront correctly.",
    fields: [
      { key: "businessType", label: "Your business type", type: "text", placeholder: "e.g. Bicycle repair shop", hint: "Type it if it is not in the list" },
    ],
    recommendedFeatures: ["customers", "customerLogin"],
  },
};

/** The industry's group key, or null for an unknown industry. */
export function getIndustryGroup(slug) {
  return INDUSTRY_SETUP[slug]?.group || null;
}

/** Full setup config for an industry, or null. */
export function getIndustrySetup(slug) {
  return INDUSTRY_SETUP[slug] || null;
}

/** The storefront template slug an industry maps to (falls back to bakery). */
export function getIndustryTemplate(slug) {
  return getTemplateForIndustry(slug) || "bakery";
}

/**
 * The human name of the industry itself. The free-text "Other" choice is not
 * in the public registry, so it is labelled explicitly instead of falling
 * back to the template (which would make it look like a retail store).
 */
export function getIndustryLabel(industry, fallbackLabel = "-") {
  if (!industry) return fallbackLabel;

  if (industry === CUSTOM_INDUSTRY_SLUG) return "Other";

  return getIndustry(industry)?.label || fallbackLabel;
}

/**
 * The human name of a business type - the free-text type for "Other",
 * the industry label otherwise, and the caller's fallback (usually the
 * template label) for tenants that predate the industry column.
 */
export function getBusinessTypeLabel(industry, setup, fallbackLabel = "-") {
  if (industry === CUSTOM_INDUSTRY_SLUG) {
    const custom = String(setup?.businessType || "").trim();

    if (custom) return custom;
  }

  if (industry) {
    const meta = getIndustry(industry);

    if (meta?.label) return meta.label;
  }

  return fallbackLabel;
}

/** Default field values for an industry's setup blob. */
export function getDefaultIndustrySetup(slug) {
  const setup = INDUSTRY_SETUP[slug];

  if (!setup) return {};

  return Object.fromEntries(
    (setup.fields || []).map((field) => [field.key, field.default ?? ""]),
  );
}

/**
 * The answers of `currentSetup` that still apply to `slug`.
 *
 * Answers are carried over so a store that is merely being re-labelled does
 * not lose its "signature product"; answers for fields the new industry does
 * not have are dropped, and fields the new industry adds fall back to that
 * industry's defaults.
 *
 * Used by the industry picker (when the customer changes their mind) and by
 * the platform admin's "Change Business Type" panel.
 */
export function carryOverIndustrySetup(currentSetup, slug) {
  const defaults = getDefaultIndustrySetup(slug);

  const fields = INDUSTRY_SETUP[slug]?.fields || [];

  const carried = {};

  if (currentSetup && typeof currentSetup === "object") {
    for (const field of fields) {
      if (Object.prototype.hasOwnProperty.call(currentSetup, field.key)) {
        carried[field.key] = currentSetup[field.key];
      }
    }
  }

  return { ...defaults, ...carried };
}

/**
 * Keep only known setup keys for an industry and normalise checkbox
 * values to booleans. Used server-side so an arbitrary payload cannot
 * scribble unknown keys onto the tenant.
 */
export function sanitizeIndustrySetup(slug, raw) {
  const setup = INDUSTRY_SETUP[slug];

  if (!setup || !raw || typeof raw !== "object") return {};

  const clean = {};

  for (const field of setup.fields || []) {
    if (!Object.prototype.hasOwnProperty.call(raw, field.key)) continue;

    const value = raw[field.key];

    if (field.type === "checkbox") {
      clean[field.key] = value === true || value === "true" || value === "on" || value === 1 || value === "1";
    } else if (field.type === "number") {
      const number = Number(value);

      clean[field.key] = Number.isFinite(number) ? number : null;
    } else {
      clean[field.key] = String(value ?? "").slice(0, 200);
    }
  }

  return clean;
}

/** Verify a slug is one of the public industries. */
export function isKnownIndustry(slug) {
  return Boolean(INDUSTRY_SETUP[slug]);
}

/** Groups with their industries resolved from the public registry. */
export function getIndustriesByGroup() {
  return INDUSTRY_GROUPS.map((group) => ({
    ...group,
    industries: INDUSTRIES.filter((industry) => {
      const setup = INDUSTRY_SETUP[industry.slug];
      return (setup?.group || industry.group) === group.key;
    }),
  }));
}

/** Features an industry normally activates (recommendations, never granted). */
export function getRecommendedFeatures(slug) {
  return INDUSTRY_SETUP[slug]?.recommendedFeatures || [];
}
