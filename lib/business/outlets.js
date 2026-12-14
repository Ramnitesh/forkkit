import { getDb } from "../core/mongodb";
import { getTenantEnabledModules } from "../growth/wallet";

/* =========================================================
   PLAN GATE
========================================================= */

export async function tenantHasMultiOutlet(tenantId) {
  const modules = await getTenantEnabledModules(tenantId);

  return modules.includes("multiOutlet");
}

/**
 * Outlet allowance per plan: Growth = unlimited, Business = 1,
 * Free = 0 (no outlet management). Pay As You Go tenants with the
 * multiOutlet module selected are unlimited too.
 *
 * Returns { allowed, limit } - limit null means unlimited.
 */
export async function getOutletAllowance(tenantId) {
  const modules = await getTenantEnabledModules(tenantId);

  if (modules.includes("multiOutlet")) {
    return { allowed: true, limit: null };
  }

  if (modules.includes("bookings")) {
    /*
     * Business plan: the multiOutlet module is off, but the plan
     * includes a single outlet (per the module matrix).
     */
    return { allowed: true, limit: 1 };
  }

  return { allowed: false, limit: 0 };
}

/* =========================================================
   QUERIES
========================================================= */

export async function listOutlets(tenantId, { activeOnly = false } = {}) {
  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        name,
        slug,
        address,
        phone,
        "businessHours",
        "isActive",
        "orderIndex",
        "createdAt"
      FROM outlets
      WHERE "tenantId" = $1
        ${activeOnly ? 'AND "isActive" = true' : ""}
      ORDER BY "orderIndex", name
    `,
    [tenantId],
  );

  return rows;
}

export async function getOutletById(tenantId, outletId) {
  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT id, "tenantId", name, slug, address, phone, "isActive"
      FROM outlets
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [outletId, tenantId],
  );

  return rows[0] || null;
}

/**
 * Validate an outletId for write operations.
 *
 * Returns { ok: true, outlet } or { ok: false, error } - the error is a
 * ready-to-send message string. Unknown/mismatched outlets are rejected;
 * null/empty is allowed (means "all outlets / no specific outlet").
 */
export async function validateOutletForWrite(tenantId, outletId) {
  if (outletId === undefined || outletId === null || outletId === "") {
    return { ok: true, outlet: null };
  }

  const outlet = await getOutletById(tenantId, outletId);

  if (!outlet) {
    return { ok: false, error: "Outlet not found" };
  }

  return { ok: true, outlet };
}

/**
 * Count outlets for plan-limit enforcement (active only).
 */
export async function countOutlets(tenantId) {
  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT COUNT(*)::int AS count
      FROM outlets
      WHERE "tenantId" = $1 AND "isActive" = true
    `,
    [tenantId],
  );

  return Number(rows[0]?.count || 0);
}
