/*
 * Current admin, dashboard and audit log. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import {
  getPlatformAuditLog,
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUDIT_ACTION_LABELS,
} from "@/lib/platform/platform-audit";
import { countPendingFeatureRequests } from "@/lib/growth/feature-payments";
import { json } from "@/api/_lib/platform/shared";

export async function overviewGet(context) {
  const { url, auth, db, action, tenantId } = context;

  /* =====================================================
     CURRENT ADMIN
  ===================================================== */

  if (action === "me") {
    return json({
      user: auth.user,
    });
  }

  /* =====================================================
     DASHBOARD
  ===================================================== */

  if (action === "dashboard") {
    const [
      tenantsResult,
      usersResult,
      suspendedResult,
      activeFeaturesResult,
      expiredFeaturesResult,
      featureRevenueResult,
      featureMrrResult,
    ] = await Promise.all([
      db.query(`
          SELECT COUNT(*)::integer AS count
          FROM tenants
        `),

      db.query(`
          SELECT COUNT(*)::integer AS count
          FROM users
        `),

      /* Access control */
      db.query(`
          SELECT COUNT(*)::integer AS count
          FROM tenants
          WHERE status = 'suspended'
        `),

      /* Features marketplace */
      db.query(`
          SELECT COUNT(DISTINCT "tenantId")::integer AS count
          FROM feature_activations
          WHERE status = 'active'
            AND amount > 0
        `),

      db.query(`
          SELECT COUNT(DISTINCT "tenantId")::integer AS count
          FROM feature_activations
          WHERE status = 'expired'
             OR ("expiresAt" IS NOT NULL AND "expiresAt"::timestamptz <= NOW())
        `),

      db.query(`
          SELECT COALESCE(SUM(amount), 0)::double precision AS total
          FROM feature_activations
          WHERE status = 'active'
            AND amount > 0
        `),

      /*
       * Annualised run-rate of the feature marketplace: what every
       * active paid activation is worth over its remaining window.
       */
      db.query(`
          SELECT
            COALESCE(SUM(annual), 0)::double precision AS total
          FROM (
            SELECT
              f."yearlyPrice"
                * (
                  CASE
                    WHEN fa."expiresAt" IS NULL THEN 1
                    ELSE GREATEST(
                      0,
                      EXTRACT(
                        DAY FROM (fa."expiresAt"::timestamptz - NOW())
                      ) / 365.0
                    )
                  END
                ) AS annual
            FROM feature_activations fa

            INNER JOIN features f
              ON f.key = fa."featureKey"

            WHERE fa.status = 'active'
              AND f.status <> 'disabled'
          ) active_paid
        `),
    ]);

    return json({
      dashboard: {
        tenants: Number(tenantsResult.rows[0].count),

        users: Number(usersResult.rows[0].count),

        /* Access control */
        suspendedTenants: Number(suspendedResult.rows[0].count),

        /* Features marketplace */
        payingTenants: Number(activeFeaturesResult.rows[0].count),

        expiredFeatures: Number(expiredFeaturesResult.rows[0].count),

        featureRevenue: Number(featureRevenueResult.rows[0].total),

        featureMrr: Number(featureMrrResult.rows[0].total),

        /* Money submitted and waiting on a human decision */
        pendingFeatureRequests: await countPendingFeatureRequests(),
      },
    });
  }

  /* =====================================================
     PLATFORM AUDIT LOG
  ===================================================== */

  if (action === "audit-log") {
    /*
     * The filter is `type`, not `action` - `action` already names
     * the dispatcher verb in this route's query string, so
     * url.searchParams.get("action") would return "audit-log" and
     * filter the log down to zero rows.
     */
    const result = await getPlatformAuditLog({
      action: url.searchParams.get("type") || null,
      targetType: url.searchParams.get("targetType") || null,
      targetId: url.searchParams.get("targetId") || null,
      limit: url.searchParams.get("limit") || 50,
      offset: url.searchParams.get("offset") || 0,
    });

    return json({
      ...result,
      actionLabels: PLATFORM_AUDIT_ACTION_LABELS,
      actions: Object.values(PLATFORM_AUDIT_ACTIONS),
    });
  }
}
