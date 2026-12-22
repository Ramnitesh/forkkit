/**
 * Feature catalog - the seed source for the Features marketplace.
 *
 * The catalog below is copied into the `features` table on first boot
 * (lib/core/mongodb.js → seedFeatureCatalog). After that the database is
 * the source of truth: platform admins edit price, label and
 * availability in /platform/features, and this constant stays as the
 * fallback for label lookups in gating code.
 *
 * Tenants activate exactly what their business needs, one feature at
 * a time, each with its own annual price and billing cycle (stored in
 * feature_activations).
 *
 * Every entitlement is a feature. There is no plan layer: a tenant can
 * turn a feature off and reactivate it, and a platform admin can grant
 * or revoke it from the Features tab. `catalog250` and
 * `unlimitedCatalog` are the two catalog tiers; only one is ever active
 * at a time, and unlimited always wins if both rows exist.
 *
 * `productLimit` / `categoryLimit` / `imageLimit` are admin-owned
 * catalog limits, copied into the `features` table on first boot. A
 * null / missing value means unlimited. The platform admin edits them
 * in /platform/features, so the caps never need a code deploy.
 *
 * Sidebar visibility and API gating both read the tenant's active
 * activations (see lib/growth/wallet.js → getTenantEnabledModules).
 *
 * This file is client-safe: no DB imports.
 */

/* =========================================================
   FEATURE CATALOG
========================================================= */

/** The free feature every tenant always has. Never purchasable. */
export const BASE_FEATURE_KEY = "customerLogin";

/** Premium storefront layouts, industry templates and wishlist. */
export const PREMIUM_STOREFRONT_KEY = "premiumStorefront";

/**
 * @deprecated Use `PREMIUM_STOREFRONT_KEY` (`premiumStorefront`) instead.
 * Kept only so that importing modules that still reference the old key
 * do not break. Will be removed in a subsequent cleanup pass.
 */
export const STOREFRONT_PRO_KEY = "storefrontPro";

/** Capped catalog tier (250 products by default, admin-editable). */
export const CATALOG_250_KEY = "catalog250";

/** Uncapped catalog tier. */
export const UNLIMITED_CATALOG_KEY = "unlimitedCatalog";

/** The catalog tiers, in upgrade order. Unlimited always wins. */
export const CATALOG_FEATURE_KEYS = [CATALOG_250_KEY, UNLIMITED_CATALOG_KEY];

/** Bookings and appointments (replaces the old Growth-plan gate). */
export const BOOKINGS_KEY = "bookings";

/** Connect the business's own WhatsApp number (Meta Embedded Signup). */
export const WHATSAPP_CONNECT_KEY = "whatsappConnect";

/** Search engine listing: sitemap, indexing and search snippet settings. */
export const SEO_FEATURE_KEY = "seo";

/** Customer QR profile: scan a customer's QR at the POS to pick them. */
export const CUSTOMER_QR_FEATURE_KEY = "customerQr";

/** Fingerprint-device attendance (ZKTeco / eSSL). Needs Teams & Staff. */
export const BIOMETRIC_ATTENDANCE_KEY = "biometricAttendance";

/** Availability values a platform admin can set on a feature. */
export const FEATURE_STATUSES = ["available", "hidden", "disabled"];

export const FEATURE_STATUS_LABELS = {
  available: "Available",
  hidden: "Hidden",
  disabled: "Disabled",
};

export const FEATURES = {
  /*
   * Premium storefront layout entitlement, sold as a standalone add-on.
   */
  premiumStorefront: {
    key: "premiumStorefront",
    label: "Premium Template & Storefront Layout",
    description:
      "Premium storefront layouts, industry templates and wishlist",
    icon: "Palette",
    yearlyPrice: 499,
  },

  /*
   * Capped catalog tier. Category/list counts are admin-owned limits,
   * not hard-coded here - null means unlimited.
   */
  catalog250: {
    key: "catalog250",
    label: "Category/Product Management (250)",
    description:
      "Up to 250 products, unlimited categories and up to 5 photos per product",
    icon: "Package",
    yearlyPrice: 499,
    productLimit: 250,
    categoryLimit: null,
    imageLimit: 5,
  },

  /*
   * Uncapped catalog tier, bundled with the paid plans and available
   * as a standalone add-on. Counts are admin-editable.
   */
  unlimitedCatalog: {
    key: "unlimitedCatalog",
    label: "Unlimited Category/Product Management",
    description:
      "Unlimited products and categories, up to 5 photos per product",
    icon: "Layers",
    yearlyPrice: 999,
    productLimit: null,
    categoryLimit: null,
    imageLimit: 5,
  },

  customerLogin: {
    key: "customerLogin",
    label: "Customer Login",
    description: "Customers log in from your storefront with OTP",
    icon: "UserRound",
    yearlyPrice: 0,
  },

  customers: {
    key: "customers",
    label: "Customers",
    description:
      "Customer directory - everyone who orders or books is captured automatically",
    icon: "Contact",
    yearlyPrice: 599,
  },

  customerWallet: {
    key: "customerWallet",
    label: "Customer Wallet",
    description: "Wallet balance, top-ups and loyalty points",
    icon: "Wallet",
    yearlyPrice: 499,
    requires: "customers",
  },

  membership: {
    key: "membership",
    label: "Membership",
    description:
      "Paid membership plans with discounts on orders, services and bookings",
    icon: "Crown",
    yearlyPrice: 799,
    requires: "customers",
  },

  invoices: {
    key: "invoices",
    label: "Invoices",
    description: "Automatic invoices with WhatsApp / email delivery",
    icon: "ReceiptText",
    yearlyPrice: 499,
  },

  /*
   * Bookings and the resources they need are one entitlement: an appointment
   * cannot be taken without the table, room or seat behind it, so there is no
   * reason to sell two cards for the same job. `resources` remains a staff
   * permission key (lib/auth/permissions.js) and a data table, not a feature.
   */
  bookings: {
    key: "bookings",
    label: "Bookings, Appointments & Resources",
    description:
      "Bookable resources (tables, rooms, beds, seats) and customer bookings or appointments from your storefront",
    icon: "CalendarClock",
    yearlyPrice: 999,
  },

  teams: {
    key: "teams",
    label: "Teams & Staff",
    description: "Staff logins, roles, shifts, attendance and assignments",
    icon: "Users",
    yearlyPrice: 599,
  },

  inventory: {
    key: "inventory",
    label: "Inventory",
    description: "Stock levels, low-stock alerts and expiry tracking",
    icon: "Boxes",
    yearlyPrice: 899,
  },

  productBarcode: {
    key: "productBarcode",
    label: "Product Barcode",
    description:
      "Create, edit, view and search product barcodes, scan items, and print barcode labels",
    icon: "Barcode",
    yearlyPrice: 499,
  },

  multiOutlet: {
    key: "multiOutlet",
    label: "Multi-Outlet",
    description: "Multiple branches under one business",
    icon: "Building2",
    yearlyPrice: 999,
  },

  /*
   * Rewards are paid into the customer wallet, so this genuinely needs
   * customerWallet on. It is not spelled out as a second prerequisite
   * because customerWallet already requires customers - so naming the
   * wallet alone transitively pulls the customer directory in too (see
   * getRequiredFeatureKeys).
   */
  coupons: {
    key: "coupons",
    label: "Referral Rewards",
    description:
      "Customers refer friends and earn wallet credits when the redeemer customer completes an order or booking",
    icon: "Gift",
    yearlyPrice: 699,
    requires: "customerWallet",
  },

  seo: {
    key: "seo",
    label: "SEO & Google Listing",
    description:
      "Let Google find your store and products: sitemap, search listing, custom title and description",
    icon: "Search",
    yearlyPrice: 499,
  },

  whatsappConnect: {
    key: "whatsappConnect",
    label: "WhatsApp Connect",
    description:
      "Connect your own WhatsApp Business number to send order updates, invoices and campaigns from your store",
    icon: "MessageCircle",
    yearlyPrice: 999,
  },

  /* Last on purpose: seedFeatureCatalog uses definition order as sortOrder. */
  customerQr: {
    key: "customerQr",
    label: "Customer QR Profile",
    description:
      "Each customer gets a QR code to show at the counter, so the POS finds them with one scan",
    icon: "QrCode",
    yearlyPrice: 299,
    requires: "customers",
  },

  biometricAttendance: {
    key: "biometricAttendance",
    label: "Fingerprint Attendance",
    description:
      "Staff mark attendance on a fingerprint device (ZKTeco / eSSL) at your outlet",
    icon: "Fingerprint",
    yearlyPrice: 499,
    requires: "teams",
  },
};

/**
 * Back-compat alias for existing imports (labels/icons only).
 */
export const MODULES = FEATURES;

/** True for the free base feature (always on, price locked to 0). */
export function isBaseFeature(featureKey) {
  return featureKey === BASE_FEATURE_KEY;
}

/** Catalog rows for the Features page, in definition order. */
export function getFeatureCatalog() {
  return Object.values(FEATURES);
}

/** Human label for a feature key (falls back to the key itself). */
export function getFeatureLabel(featureKey) {
  return FEATURES[featureKey]?.label || featureKey;
}
