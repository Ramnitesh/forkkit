import { getDb } from "@/lib/core/mongodb";
import {
  applyWalletTransaction,
  syncCustomerMembershipTier,
  tenantHasWallet,
} from "@/lib/growth/wallet";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * POST /api/business/wallet/topup/:id - approve or reject a customer
 * wallet top-up request.
 *
 * Approve credits the wallet (ledger entry, reason "Top-up approved").
 * Reject records the decision only.
 *
 * Body: { action: "approve" | "reject", adminNote? }
 */
export async function POST(request, { params }) {
  const { user, error } = await requirePermission(request, "wallet", "edit");

  if (error) return error;

  try {
    const hasWallet = await tenantHasWallet(user.tenantId);

    if (!hasWallet) {
      return err("Upgrade your plan to use the customer wallet", 403);
    }

    const { id } = await params;

    if (!id) {
      return err("Request id is required", 400);
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.walletTopupReview, body);
    if (invalid) return invalid;

    const action = String(body.action || "").trim().toLowerCase();

    if (!["approve", "reject"].includes(action)) {
      return err("action must be approve or reject", 400);
    }

    const db = getDb();

    /*
     * Claim the pending request atomically so double-clicks cannot
     * credit twice.
     */
    const { rows: claimed } = await db.query(
      `
        UPDATE wallet_topup_requests
        SET status = $1,
            "adminNote" = $2,
            "reviewedBy" = $3,
            "reviewedAt" = $4
        WHERE id = $5
          AND "tenantId" = $6
          AND status = 'pending'
        RETURNING "customerId", amount
      `,
      [
        action === "approve" ? "approved" : "rejected",
        String(body.adminNote || "").trim() || null,
        user.userId || null,
        new Date().toISOString(),
        id,
        user.tenantId,
      ],
    );

    const claim = claimed[0];

    if (!claim) {
      return err("Request not found or already processed", 404);
    }

    let balance = null;

    if (action === "approve") {
      const result = await applyWalletTransaction({
        tenantId: user.tenantId,
        customerId: claim.customerId,
        type: "credit",
        amount: Number(claim.amount),
        reason: "Wallet top-up approved",
        createdBy: user.userId || null,
      });

      if (!result.ok) {
        /*
         * Roll the claim back so the business can retry.
         */
        await db.query(
          `
            UPDATE wallet_topup_requests
            SET status = 'pending', "adminNote" = NULL,
                "reviewedBy" = NULL, "reviewedAt" = NULL
            WHERE id = $1
          `,
          [id],
        );

        return err(result.error, 400);
      }

      balance = result.balance;

      await syncCustomerMembershipTier(user.tenantId, claim.customerId);
    }

    return json({
      success: true,
      action,
      balance,
    });
  } catch (e) {
    console.error("Top-up review error:", e);
    return err("Failed to process top-up request", 500);
  }
}
