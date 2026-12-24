/*
 * A manager's cut of their outlet's revenue.
 *
 * Works like staff commission (staff-commission.js): each time an order is saved, work out what
 * the outlet's manager should have earned on it now and write only the difference from what the
 * ledger holds, so saving twice never counts twice and an edit, part payment or cancellation moves
 * the figure by exactly the change. The rows carry the note 'outlet revenue' so the staff sync,
 * which looks only at its own rows, never reverses them.
 */
import { v4 as uuid } from "uuid";

import { withTransaction } from "@/lib/core/transaction.mjs";
import { orderPaidTotal } from "@/lib/payments/order-payments.js";
import { payableTotal } from "@/lib/payments/points-value.js";
import { OUTLET_REVENUE_NOTE, commissionAdjustments, managerCommissionTarget } from "./staff-commission-math.js";

export async function syncManagerCommission(db, { tenantId, orderId, userId = null }) {
  return withTransaction(db, async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`manager-commission:${orderId}`]);

    const { rows } = await client.query(
      `SELECT items, subtotal, total, status, "paymentStatus", "paymentAmount", "paymentSource",
              "walletApplied", "membershipWalletPaid", payments, "duesCollected", "manualDiscount",
              "membershipDiscount", discount, "pointsRedeemed", "outletId"
         FROM orders WHERE id = $1 AND "tenantId" = $2`,
      [orderId, tenantId],
    );
    const order = rows[0];

    if (!order) return { changes: 0 };

    const { rows: existing } = await client.query(
      `SELECT "staffId", COALESCE(SUM(amount), 0) AS amount
         FROM staff_commission_entries
        WHERE "tenantId" = $1 AND "orderId" = $2 AND kind IN ('earned', 'reversal') AND note = $3
        GROUP BY "staffId"`,
      [tenantId, orderId, OUTLET_REVENUE_NOTE],
    );
    const held = new Map(existing.map((row) => [row.staffId, Number(row.amount)]));

    /* A manager is tied to their own outlet; one with no outlet covers the whole business. */
    const { rows: managers } = await client.query(
      `SELECT id, "managerCommissionRate" AS rate
         FROM users
        WHERE "tenantId" = $1 AND role = 'manager' AND "managerCommissionRate" IS NOT NULL
          AND COALESCE("isActive", true) = true
          AND ("outletId" IS NULL OR "outletId" = $2::text)`,
      [tenantId, order.outletId || null],
    );

    const payable = payableTotal(order);
    const paidFraction = payable > 0 ? orderPaidTotal(order) / payable : 0;
    const targets = new Map(managers.map((m) => [m.id, managerCommissionTarget(order, m.rate, paidFraction)]));
    const staffIds = [...new Set([...targets.keys(), ...held.keys()])];
    let changes = 0;

    for (const { staffId, amount, kind } of commissionAdjustments(targets, held, staffIds)) {
      await client.query(
        `INSERT INTO staff_commission_entries
           (id, "tenantId", "staffId", "orderId", kind, amount, note, "createdBy", "createdAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [uuid(), tenantId, staffId, orderId, kind, amount, OUTLET_REVENUE_NOTE, userId, new Date().toISOString()],
      );
      changes += 1;
    }

    return { changes };
  });
}

/* A sale must never fail because a manager's commission could not be written. */
export async function syncManagerCommissionSafe(db, args) {
  try {
    return await syncManagerCommission(db, args);
  } catch (error) {
    console.error("Manager commission sync failed:", error);

    return { changes: 0, failed: true };
  }
}
