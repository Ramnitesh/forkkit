/*
 * The optional short note on a product used to be labelled
 * "Message on cake / card (optional)" on every storefront, which reads wrong
 * for a salon, a laundry, a hotel, and so on. This is the single source of
 * truth for that field's label and example text, resolved from the store's
 * industry - or, for the free-text "Other" industry, the business type the
 * owner entered at signup.
 *
 * Server-safe: no React or DB imports, so business and storefront routes can
 * both use it.
 */

/* Kept local (like lib/storefront/storefront-settings.js) so client bundles do not pull
 * in the whole industry/template registry for a single constant. */
const CUSTOM_INDUSTRY_SLUG = "other";

const note = (label, placeholder) => ({ label, placeholder });

/* One entry per public industry slug (see lib/business/industries.js). */
const BY_INDUSTRY = {
  bakery: note("Message on cake (optional)", "e.g. Happy Birthday, Aarav!"),
  restaurant: note("Note for your order (optional)", "e.g. Less spicy, please"),
  cafe: note("Note for your order (optional)", "e.g. Less sugar, please"),
  "tiffin-service": note(
    "Note for your tiffin (optional)",
    "e.g. No onions, please",
  ),
  "cloud-kitchen": note(
    "Note for your order (optional)",
    "e.g. Less spicy, please",
  ),
  "ice-cream": note(
    "Note for your order (optional)",
    "e.g. Extra sprinkles, please",
  ),
  florist: note("Message on card (optional)", "e.g. Happy Anniversary!"),
  "gift-shop": note("Gift note (optional)", "e.g. From the Sharmas"),
  stationery: note(
    "Note with your order (optional)",
    "e.g. Please gift-wrap it",
  ),
  "home-decor": note(
    "Note with your order (optional)",
    "e.g. Please match the shade in the photo",
  ),
  boutique: note(
    "Note with your order (optional)",
    "e.g. Please gift-wrap it",
  ),
  "local-shop": note(
    "Note with your order (optional)",
    "e.g. Please call before delivery",
  ),
  "medical-shop": note(
    "Note with your order (optional)",
    "e.g. Please call before delivery",
  ),
  salon: note(
    "Note for your appointment (optional)",
    "e.g. Please use a light oil",
  ),
  spa: note(
    "Note for your appointment (optional)",
    "e.g. Medium pressure, please",
  ),
  clinic: note(
    "Note for your appointment (optional)",
    "e.g. Follow-up visit for fever",
  ),
  "pet-grooming": note(
    "Note for your appointment (optional)",
    "e.g. He is nervous around dryers",
  ),
  gym: note("Note for your session (optional)", "e.g. I am a beginner"),
  hotel: note("Note for your stay (optional)", "e.g. Quiet room, please"),
  "guest-house": note(
    "Note for your stay (optional)",
    "e.g. Late check-in, please",
  ),
  coworking: note("Note for your booking (optional)", "e.g. Need a monitor"),
  laundry: note(
    "Note for your laundry (optional)",
    "e.g. Gentle detergent, please",
  ),
};

const DEFAULT_NOTE = note(
  "Additional note (optional)",
  "e.g. Anything we should know?",
);

/* Legacy template keys that do not match an industry slug. */
const TEMPLATE_ALIASES = {
  tiffin: "tiffin-service",
  "local-services": "local-shop",
  "florist-shop": "florist",
};

/*
 * Keyword rules for the free-text business type stored in
 * industrySetup.businessType. The most specific wording wins.
 */
const CUSTOM_RULES = [
  {
    match: /(cake|bakery|bake|pastry|confection|dessert)/,
    message: BY_INDUSTRY.bakery,
  },
  {
    match: /(flower|florist|bouquet|arrangement)/,
    message: BY_INDUSTRY.florist,
  },
  {
    match: /(gift|hamper|present)/,
    message: BY_INDUSTRY["gift-shop"],
  },
  {
    match: /(salon|spa|beauty|hair|nail|makeup|groom|massage)/,
    message: BY_INDUSTRY.salon,
  },
  {
    match: /(hotel|guest|homestay|stay|resort|room)/,
    message: BY_INDUSTRY.hotel,
  },
  {
    match: /(laundry|dry.?clean|iron|garment)/,
    message: BY_INDUSTRY.laundry,
  },
  {
    match: /(gym|fitness|yoga|workout)/,
    message: BY_INDUSTRY.gym,
  },
  {
    match: /(cowork|desk|office)/,
    message: BY_INDUSTRY.coworking,
  },
  {
    match: /(boutique|clothing|dress|fashion)/,
    message: BY_INDUSTRY.boutique,
  },
  {
    match: /(restaurant|cafe|coffee|kitchen|tiffin|meal|food|pizza|burger|ice.?cream)/,
    message: BY_INDUSTRY.restaurant,
  },
];

function normalize(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");
}

/**
 * Label + placeholder for a tenant's optional product note field.
 *
 * `tenant` may be the full row (business side) or the small public storefront
 * snippet. Industry is authoritative; tenants that predate the industry
 * column fall back to their storefront template, and the free-text "Other"
 * business type is matched against the keywords above.
 */
export function resolveProductMessage(tenant) {
  const industry = normalize(tenant?.industry);

  if (industry === CUSTOM_INDUSTRY_SLUG) {
    const businessType = normalize(
      tenant?.industrySetup?.businessType || tenant?.businessType,
    );
    const rule = businessType
      ? CUSTOM_RULES.find((entry) => entry.match.test(businessType))
      : null;

    return rule?.message || DEFAULT_NOTE;
  }

  if (BY_INDUSTRY[industry]) return BY_INDUSTRY[industry];

  const template = normalize(tenant?.template);

  return BY_INDUSTRY[TEMPLATE_ALIASES[template] || template] || DEFAULT_NOTE;
}

/** Just the label, for callers that do not render an example. */
export function getProductMessageLabel(tenant) {
  return resolveProductMessage(tenant).label;
}
