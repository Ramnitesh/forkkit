import { getDb, ensureSchema } from "./mongodb.js";

/* =========================================================
   PLATFORM ACCESS CONTROL

   A tenant is 'active' or 'suspended'. Suspension is a flag, never a
   delete: every row of business data stays intact, so access can be
   revoked and restored at any moment.

   Because the check reads the live row on each request, an admin's
   suspend takes effect immediately — including for JWTs that were
   handed out before the suspension. There is no token blocklist.
   ========================================================= */

export const TENANT_STATUSES = ["active", "suspended"];

export const TENANT_STATUS_LABELS = {
  active: "Active",
  suspended: "Suspended",
};

export const DEFAULT_SUSPENSION_REASON =
  "This store is currently unavailable. Please contact Indocia support.";

/**
 * Access state for one tenant. Returns 'active' for a missing tenant
 * so a bad id never accidentally reads as suspended — callers that
 * care about existence check separately (404).
 */
export async function getTenantAccess(tenantId) {
  if (!tenantId) return { status: "active", suspendedAt: null, reason: null };

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT status, "suspendedAt", "suspensionReason"
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  const row = rows[0];

  if (!row) return { status: "active", suspendedAt: null, reason: null };

  const status = row.status === "suspended" ? "suspended" : "active";

  return {
    status,
    suspendedAt: row.suspendedAt || null,
    reason: row.suspensionReason || (status === "suspended" ? DEFAULT_SUSPENSION_REASON : null),
  };
}

/**
 * Boolean form for gate helpers.
 */
export async function isTenantSuspended(tenantId) {
  const access = await getTenantAccess(tenantId);

  return access.status === "suspended";
}

/**
 * The 403 payload every entry point returns for a suspended tenant, so
 * the business dashboard, the storefront and the login form all render
 * the same reason.
 */
export function tenantSuspendedError(access) {
  return {
    error: "tenant_suspended",
    message: access.reason || DEFAULT_SUSPENSION_REASON,
    status: access.status,
  };
}

/**
 * Suspend or restore a tenant. Idempotent — restoring an already
 * active tenant is a no-op, suspending an already suspended tenant
 * updates the reason.
 */
export async function setTenantAccess({ tenantId, status, reason = null }) {
  await ensureSchema();

  if (!TENANT_STATUSES.includes(status)) {
    return { ok: false, error: "Status must be 'active' or 'suspended'." };
  }

  const db = getDb();

  const now = new Date().toISOString();

  if (status === "active") {
    const { rows } = await db.query(
      `
        UPDATE tenants
        SET
          status = 'active',
          "suspendedAt" = NULL,
          "suspensionReason" = NULL
        WHERE id = $1
        RETURNING id, slug, name
      `,
      [tenantId],
    );

    if (!rows[0]) return { ok: false, error: "Tenant not found" };

    return { ok: true, tenant: rows[0], changed: true };
  }

  const { rows } = await db.query(
    `
      UPDATE tenants
      SET
        status = 'suspended',
        "suspendedAt" = COALESCE("suspendedAt", $2),
        "suspensionReason" = COALESCE(NULLIF($3, ''), $4)
      WHERE id = $1
      RETURNING id, slug, name
    `,
    [
      tenantId,
      now,
      reason ? String(reason) : null,
      DEFAULT_SUSPENSION_REASON,
    ],
  );

  if (!rows[0]) return { ok: false, error: "Tenant not found" };

  return { ok: true, tenant: rows[0], changed: true };
}
