/*
 * The business feature each permission needs switched on (tenants.enabledModules).
 * A permission not listed here belongs to the core app and is always available.
 * Mirrors the sidebar gating in app/business/layout.js.
 */
export const PERMISSION_FEATURE = {
  customers: "customers",
  wallet: "customerWallet",
  membership: "membership",
  coupons: "coupons",
  invoices: "invoices",
  inventory: "inventory",
  outlets: "multiOutlet",
  resources: "bookings",
};

/* The permissions a team member can be given: only those whose feature the business has. */
export function availablePermissions(permissions, enabledModules, { isAccommodation = false } = {}) {
  const enabled = Array.isArray(enabledModules) ? enabledModules : [];

  return permissions.filter((permission) => {
    const feature = PERMISSION_FEATURE[permission.key];
    if (!feature) return true;
    if (permission.key === "resources" && isAccommodation) return true;
    return enabled.includes(feature);
  });
}
