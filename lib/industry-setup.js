/*
 * Industry-specific signup configuration.
 *
 * One entry per public industry (lib/industries.js). This is the single
 * source of truth for:
 *   - which group an industry belongs to (the six industry groups plus the
 *     free-text "Other" choice the signup UI is organised by),
 *   - the storefront template slug the industry maps to,
 *   - the extra "setup" questions asked on signup, and
 *   - the features an industry typically activates (recommendations only;
 *     nothing is granted automatically).
 *
 * Server-safe: no React or DB imports, so both the signup API routes and
 * the client signup page can import it. Icons live in the UI layer — the
 * industry emoji already in lib/industries.js is enough for the picker.
 */

import { INDUSTRIES, getIndustry } from "./industries.js";
import { getTemplateForIndustry } from "./templates.js";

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
 * no public landing page in lib/industries.js — the visitor's own words are
 * captured in `industrySetup.businessType` instead.
 */
export const CUSTOM_INDUSTRY_SLUG = "other";

/*
 * Per-industry setup definitions.
 *
 * `fields` entries are rendered as inputs on signup step 2:
 *   type "text" | "number" | "checkbox"
 * `default` pre-fills the control (used for the checkbox state too), and
 * is stored under tenants.industrySetup[field.key].
 */
export const INDUSTRY_SETUP = {
  /* ---------------------------- Food & Beverage ---------------------------- */

  bakery: {
    group: "food",
    color: "#a0522d",
    tint: "#fdf6ec",
    setupTitle: "Tell us about your bakery",
    setupDescription:
      "Add your products, prices and any special instructions for customers.",
    fields: [
      { key: "signatureProduct", label: "Signature product", type: "text", placeholder: "e.g. Chocolate Truffle Cake", hint: "The one product you are best known for" },
      { key: "deliveryRadius", label: "Delivery radius (km)", type: "number", placeholder: "5", hint: "How far you deliver" },
      { key: "bookingEnabled", label: "Enable table reservations", type: "checkbox", hint: "Do you take advance bookings?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  restaurant: {
    group: "food",
    color: "#b91c1c",
    tint: "#fef2f2",
    setupTitle: "Tell us about your restaurant",
    setupDescription:
      "Add your menu, pricing and order details before customers message you.",
    fields: [
      { key: "signatureDish", label: "Signature dish", type: "text", placeholder: "e.g. Paneer Butter Masala", hint: "The dish you are best known for" },
      { key: "deliveryEnabled", label: "Offer food delivery", type: "checkbox", default: true, hint: "Do you deliver to customers?" },
      { key: "bookingEnabled", label: "Enable table bookings", type: "checkbox", hint: "Do you take advance table bookings?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "invoices", "resources"],
  },

  cafe: {
    group: "food",
    color: "#ca8a04",
    tint: "#fffbeb",
    setupTitle: "Tell us about your café",
    setupDescription:
      "Add your menu, prices and order details before customers message you.",
    fields: [
      { key: "signatureDrink", label: "Signature drink", type: "text", placeholder: "e.g. Signature Latte", hint: "The drink you are best known for" },
      { key: "seatingEnabled", label: "Seating for dine-in", type: "checkbox", default: true, hint: "Do you have seating for dine-in customers?" },
      { key: "deliveryEnabled", label: "Offer food delivery", type: "checkbox", hint: "Do you offer food delivery?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  "tiffin-service": {
    group: "food",
    color: "#065f46",
    tint: "#ecfdf5",
    setupTitle: "Tell us about your tiffin service",
    setupDescription:
      "Add your weekly menus, plans and meal details before customers order.",
    fields: [
      { key: "weeklyPlan", label: "Weekly plan", type: "text", placeholder: "e.g. 5-day veg thali", hint: "Your most popular weekly plan" },
      { key: "mealDays", label: "Meal days", type: "text", placeholder: "e.g. Mon-Fri", hint: "Days you deliver meals" },
      { key: "subscriptionEnabled", label: "Enable subscriptions", type: "checkbox", hint: "Do customers subscribe to a weekly plan?" },
    ],
    recommendedFeatures: ["customers", "customerLogin"],
  },

  "cloud-kitchen": {
    group: "food",
    color: "#0f766e",
    tint: "#f0fdfa",
    setupTitle: "Tell us about your cloud kitchen",
    setupDescription:
      "Add your menu, pricing and direct-order details before customers message you.",
    fields: [
      { key: "signatureDish", label: "Signature dish", type: "text", placeholder: "e.g. Butter Chicken", hint: "The dish you are best known for" },
      { key: "deliveryEnabled", label: "Offer food delivery", type: "checkbox", default: true, hint: "Do you deliver to customers?" },
      { key: "prepTime", label: "Prep time (minutes)", type: "number", placeholder: "30", hint: "Average time to prepare an order" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  "ice-cream": {
    group: "food",
    color: "#fb923c",
    tint: "#fff7ed",
    setupTitle: "Tell us about your ice cream parlour",
    setupDescription: "Add your flavours, tub sizes and pre-order details.",
    fields: [
      { key: "signatureFlavour", label: "Signature flavour", type: "text", placeholder: "e.g. Alphonso Mango", hint: "Your best-selling flavour" },
      { key: "partyTubsEnabled", label: "Take party tub orders", type: "checkbox", hint: "Do you take party tub pre-orders?" },
      { key: "deliveryEnabled", label: "Offer delivery", type: "checkbox", hint: "Do you deliver tubs?" },
    ],
    recommendedFeatures: ["customers", "customerLogin"],
  },

  /* --------------------------- Retail & Lifestyle -------------------------- */

  florist: {
    group: "retail",
    color: "#be185d",
    tint: "#fce7f3",
    setupTitle: "Tell us about your flower shop",
    setupDescription:
      "Add your bouquets, arrangements and occasion details before orders arrive.",
    fields: [
      { key: "signatureArrangement", label: "Signature arrangement", type: "text", placeholder: "e.g. Rose & Lily bouquet", hint: "Your best-selling arrangement" },
      { key: "occasionOrders", label: "Take occasion orders", type: "checkbox", default: true, hint: "Do you take wedding/occasion orders?" },
      { key: "deliveryRadius", label: "Delivery radius (km)", type: "number", placeholder: "10", hint: "How far you deliver" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  boutique: {
    group: "retail",
    color: "#7c3aed",
    tint: "#faf5ff",
    setupTitle: "Tell us about your boutique",
    setupDescription:
      "Add your collection, prices and details before customers message you.",
    fields: [
      { key: "signatureItem", label: "Signature item", type: "text", placeholder: "e.g. Floral Dress", hint: "The piece you are best known for" },
      { key: "sizesEnabled", label: "Offer sizes", type: "checkbox", default: true, hint: "Do your products come in multiple sizes?" },
      { key: "onlineOrders", label: "Sell online", type: "checkbox", hint: "Do customers order online?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "inventory"],
  },

  "local-shop": {
    group: "retail",
    color: "#0f766e",
    tint: "#f0fdfa",
    setupTitle: "Tell us about your shop",
    setupDescription:
      "Add your products, prices and details before customers message you.",
    fields: [
      { key: "signatureProduct", label: "Signature product", type: "text", placeholder: "e.g. Daily grocery kit", hint: "Your best-selling item" },
      { key: "onlineOrders", label: "Sell online", type: "checkbox", hint: "Do customers order online?" },
      { key: "pickupEnabled", label: "In-store pickup", type: "checkbox", hint: "Do customers pick up in-store?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "inventory"],
  },

  "gift-shop": {
    group: "retail",
    color: "#c2410c",
    tint: "#fff7ed",
    setupTitle: "Tell us about your gift shop",
    setupDescription:
      "Add your gifts, hampers and festive collections before orders arrive.",
    fields: [
      { key: "signatureGift", label: "Signature gift", type: "text", placeholder: "e.g. Diwali hamper", hint: "Your best-selling gift" },
      { key: "giftNotes", label: "Capture gift notes", type: "checkbox", default: true, hint: "Do you include a gift message?" },
      { key: "deliveryRadius", label: "Delivery radius (km)", type: "number", placeholder: "10", hint: "How far you deliver" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  "home-decor": {
    group: "retail",
    color: "#b45309",
    tint: "#fffbeb",
    setupTitle: "Tell us about your home decor store",
    setupDescription:
      "Add your products, dimensions and price details before enquiries arrive.",
    fields: [
      { key: "signatureItem", label: "Signature item", type: "text", placeholder: "e.g. Ceramic Vase", hint: "Your best-selling item" },
      { key: "dimensionsEnabled", label: "Offer dimensions", type: "checkbox", hint: "Do your products come in multiple sizes?" },
      { key: "enquiriesEnabled", label: "Take enquiries", type: "checkbox", default: true, hint: "Do you collect product enquiries?" },
    ],
    recommendedFeatures: ["customers", "customerLogin"],
  },

  stationery: {
    group: "retail",
    color: "#1e3a8a",
    tint: "#eff6ff",
    setupTitle: "Tell us about your stationery shop",
    setupDescription:
      "Add your products, prices and gift range details before orders arrive.",
    fields: [
      { key: "signatureItem", label: "Signature item", type: "text", placeholder: "e.g. Class Notebook Pack", hint: "Your best-selling item" },
      { key: "giftRange", label: "Offer gift range", type: "checkbox", hint: "Do you have a gift section?" },
      { key: "pickupEnabled", label: "In-store pickup", type: "checkbox", hint: "Do customers pick up in-store?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "inventory"],
  },

  /* ------------------------ Beauty & Personal Care ------------------------- */

  salon: {
    group: "beauty",
    color: "#7e22ce",
    tint: "#faf5ff",
    setupTitle: "Tell us about your salon",
    setupDescription:
      "Add your services, prices and booking details before customers message you.",
    fields: [
      { key: "signatureService", label: "Signature service", type: "text", placeholder: "e.g. Haircut & Styling", hint: "The service you are best known for" },
      { key: "appointmentsEnabled", label: "Offer appointments", type: "checkbox", default: true, hint: "Do you take advance appointments?" },
      { key: "walkInsEnabled", label: "Accept walk-ins", type: "checkbox", default: true, hint: "Can customers book without an appointment?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "resources"],
  },

  spa: {
    group: "beauty",
    color: "#0f766e",
    tint: "#f0fdfa",
    setupTitle: "Tell us about your spa",
    setupDescription:
      "Add your treatments, packages and booking details before customers message you.",
    fields: [
      { key: "signatureTreatment", label: "Signature treatment", type: "text", placeholder: "e.g. Aroma Massage", hint: "Your most popular treatment" },
      { key: "packagesEnabled", label: "Offer packages", type: "checkbox", hint: "Do you have discounted treatment packages?" },
      { key: "slotsEnabled", label: "Show available slots", type: "checkbox", default: true, hint: "Do you show available appointment times?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "resources"],
  },

  /* ---------------------------- Health & Fitness --------------------------- */

  "pet-grooming": {
    group: "health",
    color: "#7c2d12",
    tint: "#fffbeb",
    setupTitle: "Tell us about your pet grooming studio",
    setupDescription:
      "Add your services, prices and booking details before customers message you.",
    fields: [
      { key: "signatureService", label: "Signature service", type: "text", placeholder: "e.g. Full Grooming", hint: "The service you are best known for" },
      { key: "appointmentsEnabled", label: "Offer appointments", type: "checkbox", default: true, hint: "Do you take advance appointments?" },
      { key: "walkInsEnabled", label: "Accept walk-ins", type: "checkbox", hint: "Can customers book without an appointment?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "resources"],
  },

  gym: {
    group: "health",
    color: "#dc2626",
    tint: "#fff5f5",
    setupTitle: "Tell us about your gym",
    setupDescription:
      "Add your membership plans, classes and details before customers message you.",
    fields: [
      { key: "signaturePlan", label: "Signature plan", type: "text", placeholder: "e.g. Monthly membership", hint: "Your most popular plan" },
      { key: "classesEnabled", label: "Offer group classes", type: "checkbox", hint: "Do you run scheduled classes?" },
      { key: "trialsEnabled", label: "Offer trial sessions", type: "checkbox", default: true, hint: "Do you offer free trial sessions?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "membership"],
  },

  /* ------------------------ Spaces & Accommodation ------------------------- */

  hotel: {
    group: "spaces",
    color: "#1e293b",
    tint: "#f8fafc",
    setupTitle: "Tell us about your hotel",
    setupDescription:
      "Add your rooms, rates and booking details before guests message you.",
    fields: [
      { key: "signatureRoom", label: "Signature room", type: "text", placeholder: "e.g. Deluxe Room", hint: "Your best-selling room" },
      { key: "breakfastEnabled", label: "Include breakfast", type: "checkbox", hint: "Do you serve breakfast?" },
      { key: "facilitiesEnabled", label: "Have facilities", type: "checkbox", hint: "Do you have a gym/pool/spa?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "resources", "membership"],
  },

  "guest-house": {
    group: "spaces",
    color: "#7c2d12",
    tint: "#fffbeb",
    setupTitle: "Tell us about your guest house",
    setupDescription:
      "Add your rooms, rates and booking details before guests message you.",
    fields: [
      { key: "signatureRoom", label: "Signature room", type: "text", placeholder: "e.g. Double room", hint: "Your best-selling room" },
      { key: "mealsEnabled", label: "Serve meals", type: "checkbox", hint: "Do you serve meals?" },
      { key: "parkingEnabled", label: "Have parking", type: "checkbox", hint: "Do guests have parking?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "resources"],
  },

  coworking: {
    group: "spaces",
    color: "#4f46e5",
    tint: "#eef2ff",
    setupTitle: "Tell us about your coworking space",
    setupDescription: "Add your desks, meeting rooms and day-pass details.",
    fields: [
      { key: "signatureSpace", label: "Signature space", type: "text", placeholder: "e.g. Hot Desk", hint: "Your best-selling space" },
      { key: "meetingRoomsEnabled", label: "Offer meeting rooms", type: "checkbox", hint: "Do you have meeting rooms for hire?" },
      { key: "toursEnabled", label: "Offer space tours", type: "checkbox", default: true, hint: "Do you host tours?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "resources", "membership"],
  },

  /* --------------------------- Local Services ------------------------------ */

  laundry: {
    group: "everyday",
    color: "#15803d",
    tint: "#f0fdf4",
    setupTitle: "Tell us about your laundry",
    setupDescription:
      "Add your service types, prices and pickup details before customers message you.",
    fields: [
      { key: "signatureService", label: "Signature service", type: "text", placeholder: "e.g. Shirt Wash & Iron", hint: "Your best-selling service" },
      { key: "pickupEnabled", label: "Offer pickup & delivery", type: "checkbox", default: true, hint: "Do you collect and return garments?" },
      { key: "quotesEnabled", label: "Send itemised quotes", type: "checkbox", hint: "Do you send quotes before pickup?" },
    ],
    recommendedFeatures: ["customers", "customerLogin", "invoices"],
  },

  /* -------------------------------- Other ------------------------------- */

  /*
   * The catch-all for businesses that are not in the public registry. The
   * single `businessType` field is required at signup (both the client and
   * the signup API enforce it) — it is the label the business gets instead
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
export function getIndustryLabel(industry, fallbackLabel = "—") {
  if (!industry) return fallbackLabel;

  if (industry === CUSTOM_INDUSTRY_SLUG) return "Other";

  return getIndustry(industry)?.label || fallbackLabel;
}

/**
 * The human name of a business type — the free-text type for "Other",
 * the industry label otherwise, and the caller's fallback (usually the
 * template label) for tenants that predate the industry column.
 */
export function getBusinessTypeLabel(industry, setup, fallbackLabel = "—") {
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
