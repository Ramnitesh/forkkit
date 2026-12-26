/*
 * Commission for the staff tagged on a bill's service lines.
 *
 * A line may carry `staffId`. The staff member earns their commission rate
 * (users."commissionRate", percent) on that line's value after the bill's
 * discounts, before tax, in proportion to how much of the bill has been paid.
 * A cancelled or refunded bill earns nothing.
 *
 * `syncOrderCommission` works out what each staff member should have earned on
 * an order right now and writes only the difference from what the ledger
 * already holds for that order, so saving the same order twice never counts
 * twice, and an edit, a part payment or a cancellation moves the figure
 * by exactly the change. Payouts are separate rows (kind "payout").
 */
import { v4 as uuid } from "uuid";

import { withTransaction } from "@/lib/core/transaction.mjs";
import { orderPaidTotal } from "@/lib/payments/order-payments.js";
import { payableTotal } from "@/lib/payments/points-value.js";
import { OUTLET_REVENUE_NOTE, commissionAdjustments, commissionTargets, money } from "./staff-commission-math.js";

/** Brings the ledger in line with the order as it is now. */
export async function syncOrderCommission(db, { tenantId, orderId, userId = null }) {
  return withTransaction(db, async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`commission:${orderId}`]);

    const { rows } = await client.query(
      `SELECT items, subtotal, total, status, "paymentStatus", "paymentAmount",
              "paymentSource", "walletApplied", "membershipWalletPaid", payments,
              "duesCollected", "manualDiscount", "membershipDiscount", discount,
              "pointsRedeemed", "assignedStaffId"
         FROM orders WHERE id = $1 AND "tenantId" = $2`,
      [orderId, tenantId],
    );
    const order = rows[0];

    const { rows: existing } = await client.query(
      `SELECT "staffId", COALESCE(SUM(amount), 0) AS amount
         FROM staff_commission_entries
        WHERE "tenantId" = $1 AND "orderId" = $2 AND kind IN ('earned', 'reversal')
          AND note IS DISTINCT FROM '${OUTLET_REVENUE_NOTE}' AND COALESCE(note, '') NOT LIKE 'incentive:%'
        GROUP BY "staffId"`,
      [tenantId, orderId],
    );
    const held = new Map(existing.map((row) => [row.staffId, money(row.amount)]));

    /* Tagged lines, plus the bill's assigned staff, who covers the untagged ones. */
    const taggedIds = new Set(
      [
        ...(Array.isArray(order?.items) ? order.items : []).map((line) => line?.staffId),
        order?.assignedStaffId,
      ]
        .map((id) => String(id || "").trim())
        .filter(Boolean),
    );
    const staffIds = [...new Set([...taggedIds, ...held.keys()])];

    if (!order || staffIds.length === 0) return { changes: 0 };

    const { rows: staff } = await client.query(
      `SELECT id, "commissionRate" FROM users
        WHERE "tenantId" = $1 AND id = ANY($2::text[])`,
      [tenantId, staffIds],
    );
    const rates = new Map(
      staff
        .filter((row) => row.commissionRate !== null && row.commissionRate !== undefined)
        .map((row) => [row.id, Number(row.commissionRate)]),
    );

    const payable = payableTotal(order);
    const paidFraction = payable > 0 ? orderPaidTotal(order) / payable : 0;
    const targets = commissionTargets(order, rates, paidFraction);
    let changes = 0;

    for (const { staffId, amount, kind } of commissionAdjustments(targets, held, staffIds)) {
      await client.query(
        `INSERT INTO staff_commission_entries
           (id, "tenantId", "staffId", "orderId", kind, amount, note, "createdBy", "createdAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [uuid(), tenantId, staffId, orderId, kind, amount, null, userId, new Date().toISOString()],
      );
      changes += 1;
    }

    return { changes };
  });
}

/* A sale must never fail because its commission could not be written. */
export async function syncOrderCommissionSafe(db, args) {
  try {
    return await syncOrderCommission(db, args);
  } catch (error) {
    console.error("Staff commission sync failed:", error);

    return { changes: 0, failed: true };
  }
}

/*
 * Brings in orders tagged to this staff member that the ledger has not seen:
 * bills tagged and paid before commission was tracked, or whose sync failed.
 * Safe to run on every page load: it only touches orders with no entry yet.
 */
export async function syncStaffOrders(db, { tenantId, staffId, userId = null, limit = 100 }) {
  try {
    const { rows } = await db.query(
      `SELECT o.id FROM orders o
        WHERE o."tenantId" = $1
          AND (o.items @> $2::jsonb OR o."assignedStaffId" = $3)
          AND NOT EXISTS (
            SELECT 1 FROM staff_commission_entries e
             WHERE e."tenantId" = o."tenantId" AND e."orderId" = o.id AND e."staffId" = $3
               AND COALESCE(e.note, '') NOT LIKE 'incentive:%'
          )
        ORDER BY o."createdAt" DESC
        LIMIT $4`,
      [tenantId, JSON.stringify([{ staffId }]), staffId, limit],
    );

    for (const row of rows) {
      await syncOrderCommission(db, { tenantId, orderId: row.id, userId });
    }

    return { checked: rows.length };
  } catch (error) {
    console.error("Staff commission catch-up failed:", error);

    return { checked: 0, failed: true };
  }
}
