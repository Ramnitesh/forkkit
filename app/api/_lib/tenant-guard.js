import { NextResponse } from "next/server";

import { getTenantAccess, tenantSuspendedError } from "@/lib/auth/tenant-access";

/**
 * Public-facing half of the platform access control.
 *
 * `requireAuth` in ./auth.js covers every private route; these are the
 * storefront and ordering entry points, which have no session to check.
 *
 * Usage, right after a route has resolved its tenant:
 *
 *   const suspended = await tenantSuspendedGuard(tenant.id);
 *   if (suspended) return suspended;
 *
 * Returns a ready-to-send 403 when the store is suspended, otherwise
 * null so the route continues.
 */
export async function tenantSuspendedGuard(tenantId) {
  if (!tenantId) return null;

  const access = await getTenantAccess(tenantId);

  if (access.status !== "suspended") return null;

  return NextResponse.json(tenantSuspendedError(access), { status: 403 });
}
