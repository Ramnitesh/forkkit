/* =========================================================
   CONSTANTS
========================================================= */

/* Category limit for tenants without an active catalog entitlement. */
const FREE_CATEGORY_LIMIT = 3;

/* =========================================================
   CATEGORY LIMIT

   The server resolves the catalog tier from active features
   (catalog250 → unlimited categories, unlimitedCatalog → unlimited)
   and sends it as `catalogEntitlement`. A `null` categoryLimit means
   unlimited; a missing entitlement means the free tier.
========================================================= */

export function categoryLimitForTenant(tenant) {
  const entitlement = tenant?.catalogEntitlement;

  if (!entitlement) return FREE_CATEGORY_LIMIT;

  const limit = entitlement.categoryLimit;

  return limit === null || limit === undefined ? Infinity : limit;
}

/*
 * Common icons for both food businesses and salons.
 */
export const COMMON_ICONS = [
  "🎂",
  "🥐",
  "🍞",
  "🍪",
  "☕",
  "🍳",
  "🥪",
  "🧋",

  "💇",
  "💆",
  "💅",
  "✂️",
  "🪮",
  "🧖",
  "💄",
  "👰",
  "💍",
  "✨",
  "❤️",
  "🌸",
  "🌷",
  "🌹",
  "🪷",
  "💐",

  "🎁",
  "🎓",
  "🍛",
  "🍝",
  "🍽️",
  "🍕",
  "🍢",
  "🥤",
  "🌯",
  "🥗",
  "🍔",
  "🌮",
];

export const COMMON_SALON_ICONS = [
  "💇",
  "💆",
  "💅",
  "✂️",
  "🪮",
  "🧖",
  "💄",
  "👰",
  "💍",
  "✨",
  "❤️",
  "🌸",
  "🌷",
  "🌹",
  "🪷",
  "💐",
  "👩",
  "👨",
  "🧴",
  "🧖‍♀️",
  "🧖‍♂️",
  "⭐",
];

export const RESTAURANT_FLAG_DEFS = [
  {
    key: "hasExpiryDate",
    label: "Expiry-dated products",
    hint: "Show manufacturing and expiry dates when adding products in this category",
  },
  {
    key: "allowCakeMessage",
    label: "Custom message",
    hint: "Let customers add a personal message (e.g. on a cake or card)",
  },
];

export const SALON_FLAG_DEFS = [
  {
    key: "allowCustomerNote",
    label: "Customer note",
    hint: "Let customers add a note or special request while booking",
  },
];

export const emptyCategory = {
  name: "",
  icon: "🍽️",
  customVariants: [],
  customAddons: [],
  customFlags: {},
};
