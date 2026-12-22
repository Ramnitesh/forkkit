import { creditLeft } from "@/lib/growth/membership-balance";
import { getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getActiveFeatures } from "@/lib/growth/features";
import { getStaffRecordScope } from "@/lib/auth/staff-access";
import { VISIT_FILTER_SQL } from "@/lib/business/customer-visits";

/**
 * GET /api/business/customers/:id/wallet
 *
 * Just the stored balance, for the order detail view to show what is
 * available to take against a bill. Deliberately narrow: the full
 * customer endpoint also returns 25 orders, 25 ledger rows and the
 * membership history, none of which the payment controls need.
 *
 * The balance is returned whether or not the tenant still pays for the
 * wallet / membership features. A feature that lapses must not hide money
 * the customer already owns: the order detail has to be able to show a
 * real balance and settle against it as a grace period. Feature state
 * therefore travels beside the figures (`walletEnabled` /
 * `membershipEnabled`) instead of replacing them, and the caller decides
 * what is available. `enabled` is kept as an alias of `walletEnabled` for
 * older callers.
 */
export async function GET(request, { params }) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await params;

    if (!id) {
      return err("Customer id is required", 400);
    }

    const { rows } = await db.query(
      `
        SELECT
          c.id, c.name, c."walletBalance", c."outstandingAmount", c.points,
          (
            SELECT COUNT(*)::int FROM orders v
            WHERE v."customerId" = c.id AND v."tenantId" = c."tenantId"
              AND ${VISIT_FILTER_SQL("v")}
              AND ($3::text IS NULL OR v."assignedStaffId" = $3)
          ) AS "visitsCount",
          m."amountPaid", m."discountReceived"
        FROM customers c
        LEFT JOIN LATERAL (
          SELECT "amountPaid", "discountReceived", "pricePaid"
          FROM customer_memberships
          WHERE "customerId" = c.id AND status = 'active'
          ORDER BY ("pricePaid" <= 0 OR "amountPaid" - "discountReceived" > 0) DESC,
            ("startedAt"::timestamptz <= NOW()) DESC, "createdAt" DESC
          LIMIT 1
        ) m ON true
        WHERE c.id = $1
          AND c."tenantId" = $2
          AND c."isActive" = true
        LIMIT 1
      `,
      [id, user.tenantId, await getStaffRecordScope(user)],
    );

    if (!rows[0]) {
      return err("Customer not found", 404);
    }

    /*
     * Unspent membership credit, so the payment selector can say WHY a
     * source is unavailable instead of just greying it out. Same
     * amountPaid − discountReceived definition the draw itself uses.
     */
    const membershipAvailable = creditLeft(rows[0]);

    /*
     * Feature state, resolved separately from the figures above. Kept as
     * two explicit flags because they are paid for separately and can
     * lapse independently - a tenant may drop Membership while still
     * paying for the wallet.
     */
    const activeFeatures = await getActiveFeatures(user.tenantId);

    const walletEnabled = activeFeatures.includes("customerWallet");
    const membershipEnabled = activeFeatures.includes("membership");

    return json({
      enabled: walletEnabled,
      walletEnabled,
      membershipEnabled,
      wallet: {
        customerId: rows[0].id,
        name: rows[0].name || null,
        balance: Math.max(0, Number(rows[0].walletBalance || 0)),
        points: Math.max(0, Number(rows[0].points || 0)),
        /* What this customer owes; added to their next bill when it is collected. */
        outstandingAmount: Math.max(0, Number(rows[0].outstandingAmount || 0)),
        /* Past bills at this business, for the visit history on the POS card. */
        visitsCount: Number(rows[0].visitsCount || 0),
        membershipAvailable,
      },
    });
  } catch (e) {
    console.error("Customer wallet balance error:", e);
    return err("Failed to load wallet balance", 500);
  }
}
