import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { tenantHasWallet } from "@/lib/wallet";

/**
 * GET /api/business/customers/:id/wallet
 *
 * Just the stored balance, for the order detail view to show what is
 * available to take against a bill. Deliberately narrow: the full
 * customer endpoint also returns 25 orders, 25 ledger rows and the
 * membership history, none of which the payment controls need.
 */
export async function GET(request, { params }) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    await ensureSchema();

    if (!(await tenantHasWallet(user.tenantId))) {
      return json({ wallet: null, enabled: false });
    }

    const db = getDb();

    const { id } = await params;

    if (!id) {
      return err("Customer id is required", 400);
    }

    const { rows } = await db.query(
      `
        SELECT
          c.id, c.name, c."walletBalance", c.points,
          m."pricePaid", m."discountReceived"
        FROM customers c
        LEFT JOIN LATERAL (
          SELECT "pricePaid", "discountReceived"
          FROM customer_memberships
          WHERE "customerId" = c.id AND status = 'active'
          ORDER BY "createdAt" DESC
          LIMIT 1
        ) m ON true
        WHERE c.id = $1
          AND c."tenantId" = $2
          AND c."isActive" = true
        LIMIT 1
      `,
      [id, user.tenantId],
    );

    if (!rows[0]) {
      return err("Customer not found", 404);
    }

    /*
     * Unspent membership credit, so the payment selector can say WHY a
     * source is unavailable instead of just greying it out. Same
     * pricePaid − discountReceived definition the draw itself uses.
     */
    const membershipAvailable = rows[0].pricePaid
      ? Math.max(
          0,
          Number(rows[0].pricePaid || 0) - Number(rows[0].discountReceived || 0),
        )
      : 0;

    return json({
      enabled: true,
      wallet: {
        customerId: rows[0].id,
        name: rows[0].name || null,
        balance: Math.max(0, Number(rows[0].walletBalance || 0)),
        points: Math.max(0, Number(rows[0].points || 0)),
        membershipAvailable,
      },
    });
  } catch (e) {
    console.error("Customer wallet balance error:", e);
    return err("Failed to load wallet balance", 500);
  }
}
