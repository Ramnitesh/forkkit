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
 * Only genuinely standalone add-ons belong here. Anything already
 * bundled with a subscription plan is deliberately NOT a feature -
 * duplicating it would let a tenant buy something twice. In particular
 * bookings & appointments ship with the Growth plan, and staff shifts
 * and attendance ship with Teams & Staff (the `staffManagement`
 * duplicate was removed for this reason). Anything plan-gated belongs
 * in BOOKING_PLAN_SLUGS (lib/record-access.js) instead.
 *
 * Storefront Pro is the one deliberate exception. The paid base plan
 * (Business / Growth, billed through subscription_plans) is mirrored
 * as a feature so it gets the exact same lifecycle as the add-ons -
 * the tenant can turn it off and reactivate it, and a platform admin
 * can grant / revoke it in the tenant's Features tab. Its entitlement
 * row is kept in step with the subscription by the payment-approval
 * and plan-change code (see lib/subscription.js). `yearlyPrice` here
 * is only a static catalog anchor for the entry-priced paid plan; the
 * live price shown anywhere comes from subscription_plans.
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

/** The paid base plan, mirrored as a feature (see lib/subscription.js). */
export const STOREFRONT_PRO_KEY = "storefrontPro";

/** Availability values a platform admin can set on a feature. */
export const FEATURE_STATUSES = ["available", "hidden", "disabled"];

export const FEATURE_STATUS_LABELS = {
  available: "Available",
  hidden: "Hidden",
  disabled: "Disabled",
};

export const FEATURES = {
  /*
   * Storefront Pro - the paid base plan, exposed as a feature so it
   * behaves like every other feature: the tenant can turn it off and
   * reactivate it, and the platform can grant / revoke it. It is billed
   * through subscription_plans, never through the feature cart, so it
   * has no `requires` and its catalog price is just an anchor.
   */
  storefrontPro: {
    key: "storefrontPro",
    label: "Storefront Pro",
    description:
      "The paid base plan - unlimited products, categories and images, all storefront templates and priority support",
    icon: "Crown",
    yearlyPrice: 999,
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
