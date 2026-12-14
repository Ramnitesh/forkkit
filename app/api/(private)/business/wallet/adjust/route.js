import { getDb } from "@/lib/core/mongodb";
import {
  applyWalletTransaction,
  adjustCustomerPoints,
  syncCustomerMembershipTier,
  tenantHasWallet,
} from "@/lib/growth/wallet";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * POST /api/business/wallet/adjust
 *
 * Manual wallet credit/debit and/or points adjustment for one customer,
 * performed by the business (cash top-up at counter, corrections, etc).
 *
 * Body: { customerId, walletDelta?, pointsDelta?, reason? }
 * - walletDelta > 0 credits, < 0 debits.
 */
export async function POST(request) {
  const { user, error } = await requireModule(request, "customerWallet", "wallet", "edit");

  if (error) return error;

  try {
    const hasWallet = await tenantHasWallet(user.tenantId);

    if (!hasWallet) {
      return err("Upgrade your plan to use the customer wallet", 403);
    }

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.walletAdjust, body);
    if (invalid) return invalid;

    const customerId = String(body.customerId || "");

    if (!customerId) {
      return err("customerId is required", 400);
    }

    const { rows: customerRows } = await db.query(
      `
        SELECT id FROM customers
        WHERE id = $1 AND "tenantId" = $2
        LIMIT 1
      `,
      [customerId, user.tenantId],
    );

    if (!customerRows.length) {
      return err("Customer not found", 404);
    }

    const reason = String(body.reason || "").trim() || null;

    let walletBalance = null;
    let points = null;

    if (body.walletDelta !== undefined && Number(body.walletDelta) !== 0) {
      const delta = Number(body.walletDelta);

      const result = await applyWalletTransaction({
        tenantId: user.tenantId,
        customerId,
        type: delta > 0 ? "credit" : "debit",
        amount: Math.abs(delta),
        reason: reason || (delta > 0 ? "Manual credit by business" : "Manual debit by business"),
        createdBy: user.userId || null,
      });

      if (!result.ok) {
        return err(result.error, 400);
      }

      walletBalance = result.balance;
    }

    if (body.pointsDelta !== undefined && Number(body.pointsDelta) !== 0) {
      const result = await adjustCustomerPoints(
        user.tenantId,
        customerId,
        Math.trunc(Number(body.pointsDelta)),
      );

      if (!result.ok) {
        return err(result.error, 400);
      }

      points = result.points;
    }

    if (walletBalance === null && points === null) {
      return err("Nothing to adjust - provide walletDelta or pointsDelta", 400);
    }

    /*
     * Manual spend-equivalent credits can move tiers.
     */
    await syncCustomerMembershipTier(user.tenantId, customerId);

    return json({ success: true, walletBalance, points });
  } catch (e) {
    console.error("Wallet adjust error:", e);
    return err("Failed to adjust wallet", 500);
  }
}
