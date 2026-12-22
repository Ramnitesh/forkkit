/*
 * Customer-facing team preference, owned by the Team & Staff page.
 *
 * Stored on `tenants."teamSettings"` (jsonb). When enabled, the storefront
 * offers "Prefer a team member?" at checkout (booking page and product cart)
 * and /api/booking or /api/checkout records the choice on the order. A tenant
 * that never saved this setting keeps the preference hidden.
 */

export const DEFAULT_TEAM_SETTINGS = {
  showStaffPreference: false,
  /* Self check-in is refused; attendance comes from the fingerprint device. */
  requireBiometric: false,
};

/** Clamp a stored/requested value into the canonical shape. */
export function normalizeTeamSettings(value) {
  const raw =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  return {
    showStaffPreference:
      typeof raw.showStaffPreference === "boolean"
        ? raw.showStaffPreference
        : DEFAULT_TEAM_SETTINGS.showStaffPreference,
    requireBiometric:
      typeof raw.requireBiometric === "boolean"
        ? raw.requireBiometric
        : DEFAULT_TEAM_SETTINGS.requireBiometric,
  };
}

/** Resolve the effective customer-visible team setting for a tenant row. */
export function resolveTeamSettings(tenant) {
  return normalizeTeamSettings(tenant?.teamSettings);
}
