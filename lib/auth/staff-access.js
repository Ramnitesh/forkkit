import { getTenantEnabledModules } from "../growth/wallet";

/**
 * Staff record visibility.
 *
 * `orders.assignedStaffId` already answers "who served this customer", but
 * it was only ever displayed - every authenticated user could read every
 * record. This module is the single place that decides whether a user is
 * scoped to their own assigned records.
 *
 * Rules:
 *   - owners, managers and platform admins see every record;
 *   - a `staff` user sees only records assigned to their own user id;
 *   - the restriction only applies while the tenant has the `teams`
 *     feature. With Team & Staff disabled there is no roster to scope to,
 *     so the existing owner/manager workflow is left untouched.
 *
 * The same rule must be applied by the list API, the record detail API,
 * the activity timeline and any other route that returns order data. A
 * UI-only filter is not enough: a staff member could otherwise change an
 * id in the URL and read another person's record.
 */

export const TEAMS_MODULE_KEY = "teams";

export function normalizeStaffRole(user) {
  return String(user?.role || "")
    .trim()
    .toLowerCase();
}

export function isStaffRole(user) {
  return normalizeStaffRole(user) === "staff";
}

export async function teamFeatureEnabled(tenantId) {
  if (!tenantId) return false;

  const modules = await getTenantEnabledModules(tenantId);

  return Array.isArray(modules) && modules.includes(TEAMS_MODULE_KEY);
}

/**
 * Returns the user id records must be filtered to, or null when the user
 * may see the whole tenant.
 *
 * Deliberately async: the `teams` feature can be switched off at any time,
 * and the check must use the live activation state rather than a value
 * cached in the login token.
 */
export async function getStaffRecordScope(user) {
  if (!isStaffRole(user) || !user?.tenantId) return null;

  return (await teamFeatureEnabled(user.tenantId)) ? user.userId : null;
}

/**
 * Does this one record belong to the scoped staff member?
 *
 * A null scope means "not restricted" (owner/manager or teams disabled).
 * Unassigned records therefore stay visible to owners/managers and stay
 * hidden from staff.
 */
export function staffScopeAllowsRecord(scopeStaffId, record) {
  if (!scopeStaffId) return true;

  if (String(record?.assignedStaffId || "") === String(scopeStaffId)) return true;

  /* A staff member tagged on one of the bill's service lines can see that bill. */
  return (Array.isArray(record?.items) ? record.items : []).some(
    (item) => String(item?.staffId || "") === String(scopeStaffId),
  );
}

/**
 * May the scoped staff member change this record? Only the staff member the
 * bill is assigned to may. Being tagged on a line lets them see the bill and
 * their commission on it, not edit or delete it.
 */
export function staffScopeCanEditRecord(scopeStaffId, record) {
  if (!scopeStaffId) return true;

  return String(record?.assignedStaffId || "") === String(scopeStaffId);
}
