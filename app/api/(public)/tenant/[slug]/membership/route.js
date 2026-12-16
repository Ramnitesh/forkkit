import { customerSessionToken } from "@/lib/auth/session-cookies.mjs";
import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { verifyToken } from "@/lib/auth/auth";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import {
  enrollCustomerInPlan,
  getActiveCustomerMembership,
  topUpShare,
} from "@/lib/growth/membership";
import { getAccountMemberships } from "@/lib/growth/membership-account";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";

/**
 * GET /api/tenant/:slug/membership - active membership plans for the
 * storefront, plus (for a logged-in customer) their current membership.
 *
 * `memberships` lists every run the customer holds; `myMembership` is the one a
 * bill would use. `sharedRun` is populated for a shared membership with the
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
      return json({ enabled: false, plans: [], myMembership: null, memberships: [] });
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
     * Logged-in customer? Show their memberships.
     */
    let mine = { memberships: [], myMembership: null };

    const { token } = customerSessionToken(request);

    if (token) {
      const payload = verifyToken(token);

      if (payload?.role === "customer" && payload.customerId) {
        /* Also expires stale runs, so it goes before the list is read. */
        const active = await getActiveCustomerMembership(tenant.id, payload.customerId);

        mine = await getAccountMemberships(tenant.id, payload.customerId, active?.id);
      }
    }

    return json({ enabled: true, plans, ...mine });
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
