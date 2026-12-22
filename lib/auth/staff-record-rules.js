/*
 * Which records a staff member may see and change. Pure, so it is tested on
 * its own; staff-access.js re-exports it next to the scope lookup.
 */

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
