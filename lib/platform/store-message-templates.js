/*
 * Ready-made WhatsApp messages an admin can send to a store's business number
 * or owner. Placeholders like {storeName} are filled from the store's data.
 */

export const CLOSING = "\n\nRegards,\nTeam Indocia\nwww.indocia.in";

/** "sunrise CAFE" -> "Sunrise Cafe" */
export function toTitleCase(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/(^|[\s\-'.(])([a-z\u00c0-\u024f])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

const BASE_TEMPLATES = [
  {
    key: "share-store",
    label: "Share your store link with customers",
    body:
      "Hi {ownerName}, your {storeName} online store is live at {storeUrl}. " +
      "Share this link on your WhatsApp status, Instagram bio and with regular customers so they can order directly from you.",
  },
  {
    key: "festival-offer",
    label: "Festival / seasonal offer",
    body:
      "Hi {ownerName}, festive season is the best time to sell. Add a special offer on {storeName} ({storeUrl}) and " +
      "send it to your customers on WhatsApp. Need help setting up a coupon? Just reply here.",
  },
  {
    key: "add-products",
    label: "Add more products",
    body:
      "Hi {ownerName}, {storeName} currently has {productCount} products listed. Stores with more products and photos " +
      "get noticeably more orders. Want us to help add your best sellers?",
  },
  {
    key: "win-back",
    label: "Win back old customers",
    body:
      "Hi {ownerName}, send a quick message to your past customers about {storeName}: " +
      "\"We now take orders online at {storeUrl}. Order anytime, we deliver!\" It brings repeat orders. Shall I help you set it up?",
  },
  {
    key: "reviews",
    label: "Ask customers for reviews",
    body:
      "Hi {ownerName}, ask 5 of your happy customers this week to share their experience with {storeName}. " +
      "Reviews build trust for new customers visiting {storeUrl}.",
  },
  {
    key: "check-in",
    label: "Friendly check-in",
    body:
      "Hi {ownerName}, this is the Indocia team checking in on {storeName}. How is business going on the platform? " +
      "Let us know if you need any help.",
  },
  { key: "custom", label: "Write my own", body: "Hi {ownerName}, " },
];

export const MESSAGE_TEMPLATES = BASE_TEMPLATES.map((t) => ({ ...t, body: t.body + CLOSING }));

/** Values a template can use, built from the store and its users. */
export function buildTemplateValues({ tenant, users = [], storeUrl = "" }) {
  const owner = pickOwner(users);

  return {
    storeName: tenant?.name ? toTitleCase(tenant.name) : "Your Store",
    ownerName: toTitleCase(owner?.name || tenant?.ownerName) || "There",
    storeUrl: storeUrl || (tenant?.slug ? `/${tenant.slug}` : ""),
    businessType: tenant?.industry || "",
    planTier: tenant?.planTier || "",
    productCount: tenant?.productCount ?? "",
  };
}

/** The store's owner: a user with the owner role, else the first user. */
export function pickOwner(users = []) {
  return users.find((u) => /owner/i.test(u.role || "")) || users[0] || null;
}

/** Replace {placeholders}; unknown ones are left as typed. */
export function fillTemplate(body, values) {
  return String(body || "").replace(/\{(\w+)\}/g, (match, key) =>
    values[key] !== undefined && values[key] !== "" ? String(values[key]) : match,
  );
}
