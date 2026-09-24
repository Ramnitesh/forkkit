import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { verifyToken } from "@/lib/auth";
import { getTenantEnabledModules } from "@/lib/wallet";
import {
  enrollCustomerInPlan,
  getActiveCustomerMembership,
} from "@/lib/membership";

/**
 * GET /api/tenant/:slug/membership — active membership plans for the
 * storefront, plus (for a logged-in customer) their current membership.
 */
export async function GET(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();

    const { slug } = await params;

    const { rows: tenantRows } = await db.query(
      `
        SELECT id FROM tenants WHERE slug = $1 LIMIT 1
      `,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) return err("Store not found", 404);

    const modules = await getTenantEnabledModules(tenant.id);

    if (!modules.includes("membership")) {
      return json({ enabled: false, plans: [], myMembership: null });
    }

    const { rows: plans } = await db.query(
      `
        SELECT
          id, name, description, price, "durationDays", "discountPercent",
          "maxUsesPerMembership", "maxUsesPerItem", "walletCredit",
          benefits, "applicableProductIds", "applicableCategoryIds"
        FROM membership_plans
        WHERE "tenantId" = $1 AND "isActive" = true
        ORDER BY "orderIndex", "createdAt"
      `,
      [tenant.id],
    );

    /*
     * Logged-in customer? Show their current membership.
     */
    let myMembership = null;

    const authHeader = request.headers.get("authorization") || "";

    if (authHeader.startsWith("Bearer ")) {
      const payload = verifyToken(authHeader.slice(7));

      if (payload?.role === "customer" && payload.customerId) {
        const membership = await getActiveCustomerMembership(
          tenant.id,
          payload.customerId,
        );

        if (membership) {
          /*
           * Plan scope resolution so the storefront can show what the
           * discount covers and what the member has left.
           */
          const { rows: planRows } = await db.query(
            `
              SELECT
                benefits, "applicableProductIds", "applicableCategoryIds",
                "maxUsesPerMembership"
              FROM membership_plans
              WHERE id = $1
              LIMIT 1
            `,
            [membership.planId],
          );

          const plan = planRows[0] || {};

          const productIds = Array.isArray(plan.applicableProductIds)
            ? plan.applicableProductIds.map(String)
            : [];

          const categoryIds = Array.isArray(plan.applicableCategoryIds)
            ? plan.applicableCategoryIds.map(String)
            : [];

          let applicableNames = [];

          if (productIds.length || categoryIds.length) {
            const { rows: itemRows } = await db.query(
              `
                SELECT name FROM products
                WHERE "tenantId" = $1
                  AND (
                    id = ANY($2::text[])
                    OR "categoryId" = ANY($3::text[])
                  )
                ORDER BY name
                LIMIT 30
              `,
              [tenant.id, productIds, categoryIds],
            );

            applicableNames = itemRows.map((row) => row.name);
          }

          const maxUses = Math.max(
            0,
            Math.floor(Number(plan.maxUsesPerMembership || 0)),
          );

          const usesCount = Math.max(0, Number(membership.usesCount || 0));

          myMembership = {
            planName: membership.planName,
            startedAt: membership.startedAt,
            expiresAt: membership.expiresAt,
            discountPercent: membership.discountPercent,
            benefits: Array.isArray(plan.benefits) ? plan.benefits : [],
            applicableNames,
            usesCount,
            maxUses,
            usesRemaining: maxUses > 0 ? Math.max(0, maxUses - usesCount) : null,
          };
        }
      }
    }

    return json({ enabled: true, plans, myMembership });
  } catch (e) {
    console.error("Public membership error:", e);
    return err("Failed to load membership plans", 500);
  }
}

/**
 * POST /api/tenant/:slug/membership — a logged-in customer joins a plan
 * and pays from their wallet.
 *
 * Body: { planId }
 */
export async function POST(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();

    const { slug } = await params;

    const { rows: tenantRows } = await db.query(
      `
        SELECT id FROM tenants WHERE slug = $1 LIMIT 1
      `,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) return err("Store not found", 404);

    const modules = await getTenantEnabledModules(tenant.id);

    if (!modules.includes("membership")) {
      return err("Memberships are not available at this store", 403);
    }

    /*
     * Only logged-in customers can self-join.
     */
    const authHeader = request.headers.get("authorization") || "";

    const payload = authHeader.startsWith("Bearer ")
      ? verifyToken(authHeader.slice(7))
      : null;

    if (payload?.role !== "customer" || !payload.customerId) {
      return err("Log in to join a membership", 401);
    }

    const body = await request.json();

    const result = await enrollCustomerInPlan({
      tenantId: tenant.id,
      customerId: payload.customerId,
      planId: String(body.planId || ""),
      paymentType: "wallet",
    });

    if (!result.ok) {
      return err(result.error || "Unable to join this plan", 400);
    }

    return json({ success: true, membership: result.membership }, 201);
  } catch (e) {
    console.error("Public membership join error:", e);
    return err("Unable to join membership", 500);
  }
}
