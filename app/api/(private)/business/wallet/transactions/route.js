import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { tenantHasWallet } from "@/lib/growth/wallet";

/**
 * GET /api/business/wallet/transactions
 *
 * The wallet ledger of the whole business, newest first, with the customer
 * on each row. Read only: balances change through applyWalletTransaction().
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "customerWallet", "wallet", "read");

  if (error) return error;

  try {
    if (!(await tenantHasWallet(user.tenantId))) {
      return json({ transactions: [] });
    }

    const { rows } = await getDb().query(
      `
        SELECT w.id, w.type, w.amount, w.reason, w."orderId", w."balanceAfter",
               w."createdAt", c.id AS "customerId", c.name AS "customerName",
               c.phone AS "customerPhone"
        FROM wallet_transactions w
        JOIN customers c ON c.id = w."customerId" AND c."tenantId" = w."tenantId"
        WHERE w."tenantId" = $1
        ORDER BY w."createdAt" DESC
        LIMIT 500
      `,
      [user.tenantId],
    );

    return json({ transactions: rows });
  } catch (e) {
    console.error("Wallet transactions error:", e);
    return err("Failed to load wallet transactions", 500);
  }
}
