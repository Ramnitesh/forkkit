import { ensureSchema, getDb } from "@/lib/mongodb";

import { json } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";
import { getEffectivePermissions } from "@/lib/permissions";
import { getTenantPlanSlug } from "@/lib/wallet";
import { getActiveFeatures } from "@/lib/features";

/** GET /api/business/me — authenticated user + business profile. */
export async function GET(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();
    const { rows } = await db.query(
      `
        SELECT id, "tenantId", email, name, phone, role, permissions, "isActive", "outletId", responsibility
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [user.userId],
    );

    const loggedInUser = rows[0];

    if (!loggedInUser) {
      return json({ error: "User not found" }, 404);
    }

    if (loggedInUser.isActive === false) {
      return json({ error: "Account deactivated" }, 403);
    }

    const effectivePermissions = getEffectivePermissions(loggedInUser);

    const tenant = await getTenantById(db, loggedInUser.tenantId);

    if (!tenant) {
      return json({ error: "Business not found" }, 404);
    }

    /*
     * Authoritative feature set for nav gating: resolved from the
     * tenant's feature activations (Features marketplace). planSlug is
     * kept only for legacy billing display.
     */
    const planSlug = await getTenantPlanSlug(loggedInUser.tenantId);

    const enabledModules = await getActiveFeatures(loggedInUser.tenantId);

    return json({
      user: {
        ...loggedInUser,
        permissions: effectivePermissions,
      },
      business: { ...tenant, planSlug, enabledModules },
      tenant: { ...tenant, planSlug, enabledModules },
    });
  } catch (error) {
    console.error("Business profile error:", error);
    return json({ error: "Failed to load business profile" }, 500);
  }
}