/*
 * What a deleted order leaves behind in the team's earnings.
 *
 * Deleting an order removes the sale, so the commission it earned must be taken back and the monthly
 * incentive of everyone it counted toward recalculated without it. Call `captureOrderEarnings` before
 * the delete and `settleDeletedOrderEarnings` after it commits; the second never throws, so a delete is
 * never undone by a ledger problem.
 */
import { v4 as uuid } from "uuid";

import { withTransaction } from "@/lib/core/transaction.mjs";
import { money } from "./staff-commission-math.js";
import { syncOrderIncentives } from "./staff-incentive.js";

/** The order's own fields and what the ledger holds for it, read while the order still exists. */
export async function captureOrderEarnings(db, { tenantId, orderId }) {
  const { rows } = await db.query(
    `SELECT items, "assignedStaffId", "outletId", "createdAt" FROM orders WHERE id = $1 AND "tenantId" = $2`,
    [orderId, tenantId],
  );
  const { rows: held } = await db.query(
    `SELECT "staffId", note, COALESCE(SUM(amount), 0) AS amount
       FROM staff_commission_entries
      WHERE "tenantId" = $1 AND "orderId" = $2 AND kind IN ('earned', 'reversal')
      GROUP BY "staffId", note`,
    [tenantId, orderId],
  );

  return { order: rows[0] || null, held: held.map((row) => ({ ...row, amount: money(row.amount) })) };
}

/** Reverses the commission the order earned, then recalculates the incentive it counted toward. */
export async function settleDeletedOrderEarnings(db, { tenantId, orderId, userId = null, captured }) {
  try {
    if (!captured?.order) return { reversed: 0 };

    const owed = captured.held.filter((row) => Math.abs(row.amount) >= 0.01);

    await withTransaction(db, async (client) => {
      for (const row of owed) {
        await client.query(
          `INSERT INTO staff_commission_entries
             (id, "tenantId", "staffId", "orderId", kind, amount, note, "createdBy", "createdAt")
           VALUES ($1,$2,$3,$4,'reversal',$5,$6,$7,$8)`,
          [uuid(), tenantId, row.staffId, orderId, -row.amount, row.note, userId, new Date().toISOString()],
        );
      }
    });

    await syncOrderIncentives(db, { tenantId, orderId, userId, order: captured.order, staffIds: owed.map((row) => row.staffId) });

    return { reversed: owed.length };
  } catch (error) {
    console.error("Deleted order earnings failed:", error);

    return { reversed: 0, failed: true };
  }
}
