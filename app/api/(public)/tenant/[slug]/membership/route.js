import { customerSessionToken } from "@/lib/auth/session-cookies.mjs";
import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { verifyToken } from "@/lib/auth/auth";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import {
  enrollCustomerInPlan,
  getActiveCustomerMembership,
  itemUsageCounts,
  getSharedRunView,
  topUpShare,
} from "@/lib/growth/membership";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";

/**
 * GET /api/tenant/:slug/membership - active membership plans for the
 * storefront, plus (for a logged-in customer) their current membership.
 *
 * `myMembership.sharedRun` is populated for a shared membership with the
 * cohort's contribution split and recent redemptions. A member's phone is
 * included only as a fallback for rows with no name on file.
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

    const suspended = await tenantSuspendedGuard(tenant.id);

    if (suspended) return suspended;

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

    const { token } = customerSessionToken(request);

    if (token) {
      const payload = verifyToken(token);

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
                "maxUsesPerMembership", "maxUsesPerItem"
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

          /* null = the plan covers everything. */
          let coveredProductIds = null;

          if (productIds.length || categoryIds.length) {
            const { rows: itemRows } = await db.query(
              `
                SELECT id, name FROM products
                WHERE "tenantId" = $1
                  AND (
                    id = ANY($2::text[])
                    OR "categoryId" = ANY($3::text[])
                  )
                ORDER BY name
              `,
              [tenant.id, productIds, categoryIds],
            );

            coveredProductIds = itemRows.map((row) => String(row.id));
            applicableNames = itemRows.slice(0, 30).map((row) => row.name);
          }

          const maxUses = Math.max(
            0,
            Math.floor(Number(plan.maxUsesPerMembership || 0)),
          );

          const usesCount = Math.max(0, Number(membership.usesCount || 0));

          /*
           * Two different money figures, deliberately kept apart:
           *   deducted - credit actually drawn from the prepaid
           *     allowance (discountReceived), i.e. what left the plan.
           *   saved - the discount benefit granted on those bills
           *     (discountSaved). It can exceed the draw when the
           *     allowance ran short.
           * `used` mirrors `deducted` for existing callers.
           */
          const contributed = Math.max(0, Number(membership.pricePaid || 0));

          const deducted = Math.max(
            0,
            Number(membership.discountReceived || 0),
          );

          const saved = Math.max(0, Number(membership.discountSaved || 0));

          const maxUsesPerItem = Math.max(
            0,
            Math.floor(Number(plan.maxUsesPerItem || 0)),
          );

          /* A shared run has its own activity feed; a solo member gets this one. */
          const history = membership.sharedRunId
            ? []
            : (
                await db.query(
                  `
                    SELECT id, "orderId", type, "itemsUsed", "discountAmount",
                           "balanceDraw", "createdAt"
                    FROM membership_usages
                    WHERE "tenantId" = $1 AND "membershipId" = $2
                    ORDER BY "createdAt" DESC
                    LIMIT 50
                  `,
                  [tenant.id, membership.id],
                )
              ).rows;

          myMembership = {
            id: membership.id,
            planName: membership.planName,
            startedAt: membership.startedAt,
            expiresAt: membership.expiresAt,
            discountPercent: membership.discountPercent,
            benefits: Array.isArray(plan.benefits) ? plan.benefits : [],
            applicableNames,
            history,
            coveredProductIds,
            maxUsesPerItem,
            itemUses: maxUsesPerItem
              ? await itemUsageCounts(db, membership.id)
              : {},
            usesCount,
            maxUses,
            usesRemaining:
              maxUses > 0 ? Math.max(0, maxUses - usesCount) : null,
            isShared: Boolean(membership.sharedRunId),
            sharedRunId: membership.sharedRunId || null,
            groupId: membership.groupId || null,
            contributed,
            used: deducted,
            deducted,
            saved,
            spent: Math.max(0, Number(membership.totalSpend || 0)),
            walletUsed: Math.max(0, Number(membership.walletUsed || 0)),
            remaining: Math.max(0, contributed - deducted),
            /*
             * Who else is in the run, and what everyone has redeemed.
             * Only ever populated for a shared membership, and it
             * carries names only - no cohort member's phone number
             * crosses this public route.
             */
            sharedRun: membership.sharedRunId
              ? await getSharedRunView({
                  tenantId: tenant.id,
                  sharedRunId: membership.sharedRunId,
                  viewerCustomerId: payload.customerId,
                })
              : null,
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
 * POST /api/tenant/:slug/membership - a logged-in customer joins a plan
 * (paid from their wallet) or tops up their shared-membership share.
 *
 * Body (join):           { planId }
 * Body (top-up/share):   { action: "contribute", membershipId, amount }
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

    const suspended = await tenantSuspendedGuard(tenant.id);

    if (suspended) return suspended;

    const modules = await getTenantEnabledModules(tenant.id);

    if (!modules.includes("membership")) {
      return err("Memberships are not available at this store", 403);
    }

    /*
     * Only logged-in customers can self-join / self-serve.
     */
    const { token, refused } = customerSessionToken(request);

    if (refused) return err("forbidden", 403);

    const payload = token ? verifyToken(token) : null;

    if (payload?.role !== "customer" || !payload.customerId) {
      return err("Log in to manage your membership", 401);
    }

    const body = await request.json();
    const invalid = refuseBody(publicBodies.membership, body);
    if (invalid) return invalid;

    /*
     * Self-service: top up their own share of a shared membership.
     */
    if (body.action === "contribute") {
      const membershipId = String(body.membershipId || "");

      const amount = Math.max(0, Number(body.amount || 0));

      if (!membershipId || amount <= 0) {
        return err("membershipId and amount are required", 400);
      }

      const { rows: ownedRows } = await db.query(
        `
          SELECT id FROM customer_memberships
          WHERE id = $1
            AND "tenantId" = $2
            AND "customerId" = $3
            AND status = 'active'
          LIMIT 1
        `,
        [membershipId, tenant.id, payload.customerId],
      );

      if (!ownedRows[0]) {
        return err("Membership not found for this account", 404);
      }

      const result = await topUpShare({
        tenantId: tenant.id,
        membershipId,
        amount,
        paymentType: "wallet",
      });

      if (!result.ok) {
        return err(result.error || "Unable to add contribution", 400);
      }

      return json({ success: true, pricePaid: result.pricePaid });
    }

    const idempotencyKey =
      String(
        body.idempotencyKey || request.headers.get("idempotency-key") || "",
      ).trim() || null;

    const result = await enrollCustomerInPlan({
      tenantId: tenant.id,
      customerId: payload.customerId,
      planId: String(body.planId || ""),
      paymentType: "wallet",
      idempotencyKey,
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
