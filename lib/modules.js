/**
 * Feature catalog — the Features marketplace.
 *
 * Tenants activate exactly what their business needs, one feature at
 * a time, each with its own annual price and billing cycle (stored in
 * feature_activations). There are no plan tiers anymore: no
 * "unlock on Business" restrictions anywhere in the product.
 *
 * Sidebar visibility and API gating both read the tenant's active
 * activations (see lib/wallet.js → getTenantEnabledModules).
 *
 * This file is client-safe: no DB imports.
 */

/* =========================================================
   FEATURE CATALOG
========================================================= */

export const FEATURES = {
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
      "Customer directory — everyone who orders or books is captured automatically",
    icon: "Contact",
    yearlyPrice: 599,
  },

  customerWallet: {
    key: "customerWallet",
    label: "Customer Wallet",
    description: "Wallet balance, top-ups and loyalty points",
    icon: "Wallet",
    yearlyPrice: 499,
  },

  membership: {
    key: "membership",
    label: "Membership",
    description:
      "Paid membership plans with discounts on orders, services and bookings",
    icon: "Crown",
    yearlyPrice: 799,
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
    description: "Tables, rooms, beds, seats, parking — bookable assets",
    icon: "Armchair",
    yearlyPrice: 499,
  },

  teams: {
    key: "teams",
    label: "Teams & Staff",
    description: "Staff logins with role-based permissions",
    icon: "Users",
    yearlyPrice: 599,
  },

  staffManagement: {
    key: "staffManagement",
    label: "Staff Management",
    description: "Shifts, attendance, assignments and performance",
    icon: "ClipboardCheck",
    yearlyPrice: 599,
  },

  inventory: {
    key: "inventory",
    label: "Inventory",
    description: "Stock levels, low-stock alerts and expiry tracking",
    icon: "Boxes",
    yearlyPrice: 899,
  },

  multiOutlet: {
    key: "multiOutlet",
    label: "Multi-Outlet",
    description: "Multiple branches under one business",
    icon: "Building2",
    yearlyPrice: 999,
  },
};

/**
 * Back-compat alias for existing imports (labels/icons only).
 */
export const MODULES = FEATURES;

/** Catalog rows for the Features page, in definition order. */
export function getFeatureCatalog() {
  return Object.values(FEATURES);
}

/** Human label for a feature key (falls back to the key itself). */
export function getFeatureLabel(featureKey) {
  return FEATURES[featureKey]?.label || featureKey;
}
