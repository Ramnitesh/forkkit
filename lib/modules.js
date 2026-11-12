/**
 * Feature catalog - the seed source for the Features marketplace.
 *
 * The catalog below is copied into the `features` table on first boot
 * (lib/mongodb.js → seedFeatureCatalog). After that the database is
 * the source of truth: platform admins edit price, label and
 * availability in /platform/features, and this constant stays as the
 * fallback for label lookups in gating code.
 *
 * Tenants activate exactly what their business needs, one feature at
 * a time, each with its own annual price and billing cycle (stored in
 * feature_activations).
 *
 * Base-plan entitlements are features too. The paid Business / Growth
 * plans auto-include `premiumStorefront` and `unlimitedCatalog`, and
 * every feature keeps the same activation lifecycle: a tenant can turn
 * it off and reactivate it, and a platform admin can grant / revoke it
 * from the Features tab. `catalog250` is the standalone capped tier and
 * is never bundled with a plan.
 *
 * `productLimit` / `categoryLimit` / `imageLimit` are admin-owned
 * catalog limits, copied into the `features` table on first boot. A
 * null / missing value means unlimited. The platform admin edits them
 * in /platform/features, so the caps never need a code deploy.
 *
 * Sidebar visibility and API gating both read the tenant's active
 * activations (see lib/wallet.js → getTenantEnabledModules).
 *
 * This file is client-safe: no DB imports.
 */

/* =========================================================
   FEATURE CATALOG
========================================================= */

/** The free feature every tenant always has. Never purchasable. */
export const BASE_FEATURE_KEY = "customerLogin";

/**
 * Legacy key from the old one-card "Storefront Pro" model. It is no
 * longer part of the catalog; it survives only so the migration can
 * read old activation rows and API payloads can keep a derived
 * compatibility alias.
 */
export const STOREFRONT_PRO_KEY = "storefrontPro";

/** Premium storefront layouts, industry templates and wishlist. */
export const PREMIUM_STOREFRONT_KEY = "premiumStorefront";

/** Capped catalog tier (250 products by default, admin-editable). */
export const CATALOG_250_KEY = "catalog250";

/** Uncapped catalog tier. */
export const UNLIMITED_CATALOG_KEY = "unlimitedCatalog";

/** The catalog tiers, in upgrade order. Unlimited always wins. */
export const CATALOG_FEATURE_KEYS = [CATALOG_250_KEY, UNLIMITED_CATALOG_KEY];

/**
 * Features included with any paid subscription plan (Business /
 * Growth). lib/subscription.js materializes these rows with
 * source = 'plan' on payment and deactivates only those rows on
 * downgrade, so separately purchased add-ons survive.
 */
export const PAID_PLAN_FEATURE_KEYS = [
  PREMIUM_STOREFRONT_KEY,
  UNLIMITED_CATALOG_KEY,
];

/** Availability values a platform admin can set on a feature. */
export const FEATURE_STATUSES = ["available", "hidden", "disabled"];

export const FEATURE_STATUS_LABELS = {
  available: "Available",
  hidden: "Hidden",
  disabled: "Disabled",
};

export const FEATURES = {
  /*
   * Legacy Storefront Pro. The tenant marketplace filters this key, so
   * it is never sold. It stays in the catalog only so the split
   * migration can still read old activation rows (pruneRetiredFeatures
   * deletes activations for keys removed from this constant). The
   * migration deactivates the old rows once it has copied them.
   */
  storefrontPro: {
    key: "storefrontPro",
    label: "Storefront Pro (Legacy)",
    description:
      "Legacy base-plan entitlement - migrated to Premium Template & Storefront Layout + Unlimited Category/Product Management",
    icon: "Crown",
    yearlyPrice: 999,
  },

  /*
   * Premium storefront - the paid plans' layout entitlement. Billed
   * through subscription_plans, but also sold as a standalone add-on
   * for tenants that want the look without the catalog tier.
   */
  premiumStorefront: {
    key: "premiumStorefront",
    label: "Premium Template & Storefront Layout",
    description:
      "Premium storefront layouts, industry templates, wishlist and premium SEO presentation",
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

  resources: {
    key: "resources",
    label: "Resources",
    description: "Tables, rooms, beds, seats, parking - bookable assets",
    icon: "Armchair",
    yearlyPrice: 499,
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
