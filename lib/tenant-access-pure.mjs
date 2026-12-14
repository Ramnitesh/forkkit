export const DEFAULT_SUSPENSION_REASON =
  "This store is currently unavailable. Please contact Indocia support.";

export function tenantSuspendedError(access) {
  return {
    error: "tenant_suspended",
    message: access?.reason || DEFAULT_SUSPENSION_REASON,
    status: access?.status,
  };
}

export function resolveTenantAccess(row) {
  if (!row) {
    return {
      status: "active",
      suspendedAt: null,
      reason: null,
    };
  }

  const status = row.status === "suspended" ? "suspended" : "active";

  return {
    status,
    suspendedAt: row.suspendedAt || null,
    reason:
      row.suspensionReason ||
      (status === "suspended" ? DEFAULT_SUSPENSION_REASON : null),
  };
}
