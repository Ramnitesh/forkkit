import { getDb } from "../core/mongodb";

/* =========================================================
   WHO AN ORDER IS "ASSIGNED" TO
========================================================= */

/*
 * `orders.assignedStaffId` answers "who served this customer" - it feeds
 * the record's staff line, the workload/revenue figures on the team page
 * and the availability check behind the assign dropdown. It is written
 * from three places: the counter's create form, the order detail save,
 * and the public booking route (where a customer may request a specific
 * team member, or the business itself books someone in).
 *
 * Each of those used to validate the id against
 * `role IN ('staff', 'manager')` and refuse the whole save with
 * "Staff member not found" when it did not match. Three ways that fired
 * on a save nobody could then fix:
 *
 *   1. The tenant has no staff yet. The owner IS the one doing the work,
 *      and the public booking route has always accepted any active user
 *      of the tenant - so the booking arrives carrying the owner, and
 *      the owner is not in `role IN ('staff', 'manager')`.
 *   2. The staff member was deleted or deactivated after the record was
 *      assigned to them. The id is now dangling, and the tenant cannot
 *      pick a replacement because there is nobody in the dropdown.
 *   3. The record was created before any staff existed and has never
 *      been assigned at all - nothing to send, so nothing to validate,
 *      and the record sat on `NULL` while the tenant had no way to see
 *      who it belonged to.
 *
 * In all three the answer is the same person: the owner. So instead of
 * a 400 that says "Staff member not found" to a business that has never
 * had a staff member to find, resolve:
 *
 *   requested id that is an active user of this tenant  → that id
 *   (the owner counts - see the booking route's own rule)
 *
 *   requested id that no longer resolves                → the owner
 *
 *   no id at all, tenant has active staff/manager       → NULL
 *   (an explicit "Unassigned" is honoured - the counter can see staff
 *    in the dropdown, so an empty value there is a choice)
 *
 *   no id at all, tenant has no active staff/manager    → the owner
 *   (the default: there is no team yet, so the owner is who served the
 *    customer, and an unassigned first record tells the tenant nothing)
 *
 * Fallback order for "the owner": an active owner, else an active
 * manager, else the oldest active user of the tenant, else NULL (no
 * active users at all - a record still has to be saveable, so the
 * assignment clears rather than failing the write).
 *
 * Returns just the id, or NULL. The caller keeps its own permission
 * check for WHO may assign - this function only decides who the id
 * points at.
 */
export async function resolveAssignedStaffId({ tenantId, requestedId }) {
  const db = getDb();

  const requested = String(requestedId || "").trim();

  /*
   * The whole active team, ordered so the first row is also the
   * fallback: owner, then manager, then staff. A tenant has one to a few
   * dozen users, so this one query answers both questions - "is this id
   * still an active member here?" and "who is the owner?" - instead of
   * two round trips that could disagree with each other.
   */
  const { rows } = await db.query(
    `
      SELECT id, role
      FROM users
      WHERE "tenantId" = $1
        AND "isActive" = true
      ORDER BY
        CASE role
          WHEN 'owner' THEN 0
          WHEN 'manager' THEN 1
          WHEN 'staff' THEN 2
          ELSE 3
        END,
        "createdAt" ASC
    `,
    [tenantId],
  );

  const fallback =
    rows.find((row) => row.role === "owner") ||
    rows.find((row) => row.role === "manager") ||
    rows[0] ||
    null;

  if (requested) {
    const match = rows.find((row) => row.id === requested);

    if (match) return match.id;

    return fallback ? fallback.id : null;
  }

  const hasTeam = rows.some(
    (row) => row.role === "staff" || row.role === "manager",
  );

  if (hasTeam) return null;

  return fallback ? fallback.id : null;
}

/**
 * The business owner (or, with no owner, the first manager): who a bill goes to
 * when it closes. Null when the tenant has no active user at all.
 */
export async function resolveOwnerId(tenantId) {
  const { rows } = await getDb().query(
    `
      SELECT id
      FROM users
      WHERE "tenantId" = $1
        AND "isActive" = true
        AND role IN ('owner', 'manager')
      ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, "createdAt" ASC
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0]?.id || null;
}
