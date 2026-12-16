import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { getCatalogEntitlement } from "@/lib/growth/plan-limits";
import { getActiveFeatures } from "@/lib/growth/features";
import { PREMIUM_STOREFRONT_KEY, BOOKINGS_KEY } from "@/lib/business/modules";

/** GET /api/business/me - authenticated user + business profile. */
export async function GET(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();
    const { rows } = await db.query(
      `
        SELECT id, "tenantId", email, name, phone, role, permissions, "isActive", "outletId", responsibility, "partnerAccountId",
               ("loginPinHash" IS NOT NULL) AS "hasLoginPin"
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
     * tenant's feature activations (Features marketplace). These
     * booleans are conveniences over `enabledModules`; the list remains
     * the single source of truth.
     */
    const enabledModules = await getActiveFeatures(loggedInUser.tenantId);

    const catalogEntitlement = await getCatalogEntitlement(
      loggedInUser.tenantId,
    );

    const premiumStorefront = enabledModules.includes(PREMIUM_STOREFRONT_KEY);
    const bookings = enabledModules.includes(BOOKINGS_KEY);

    const business = {
      ...tenant,
      premiumStorefront,
      bookings,
      catalogEntitlement,
      enabledModules,
    };

    return json({
      user: {
        ...loggedInUser,
        permissions: effectivePermissions,
      },
      business,
      tenant: business,
    });
  } catch (error) {
    console.error("Business profile error:", error);
    return json({ error: "Failed to load business profile" }, 500);
  }
}