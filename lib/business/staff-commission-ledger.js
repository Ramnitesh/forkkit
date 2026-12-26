/*
 * A staff member's commission balance and payouts, from staff_commission_entries.
 * Earned and reversed rows come from syncing orders (staff-commission.js);
 * a payout is a negative row written here.
 */
import { PAYOUT_METHODS } from "./payout-methods.js";
import { v4 as uuid } from "uuid";

import { withTransaction } from "@/lib/core/transaction.mjs";
import { money } from "./staff-commission-math.js";

/*
 * Earnings of an order that has since been deleted no longer count: rows tied to an order that is
 * gone are left out (a payout has no order, so it always counts).
 *
 * Commission and incentive share the table but keep separate books: an incentive row has the
 * note "incentive:YYYY-MM" and is paid out with its own kind, "incentive_payout".
 */
const IS_INCENTIVE = `COALESCE(e.note, '') LIKE 'incentive:%'`;

async function balanceOf(db, { tenantId, staffId, incentive }) {
  const earnedWhere = incentive ? IS_INCENTIVE : `NOT (${IS_INCENTIVE})`;
  const payoutKind = incentive ? "incentive_payout" : "payout";
  /* An incentive row always belongs to an order; one without an order (or whose order is gone) never counts. */
  const hasOrder = incentive ? `o.id IS NOT NULL` : `(e."orderId" IS NULL OR o.id IS NOT NULL)`;
  const { rows } = await db.query(
    `SELECT
       COALESCE(SUM(e.amount) FILTER (WHERE e.kind IN ('earned', 'reversal') AND ${earnedWhere} AND ${hasOrder}), 0) AS earned,
       COALESCE(-SUM(e.amount) FILTER (WHERE e.kind = '${payoutKind}'), 0) AS "paidOut"
     FROM staff_commission_entries e
     LEFT JOIN orders o ON o.id = e."orderId" AND o."tenantId" = e."tenantId"
     WHERE e."tenantId" = $1 AND e."staffId" = $2`,
    [tenantId, staffId],
  );
  const earned = money(rows[0]?.earned);
  const paidOut = money(rows[0]?.paidOut);

  return { earned, paidOut, due: money(earned - paidOut) };
}

export const commissionBalance = (db, args) => balanceOf(db, { ...args, incentive: false });
export const incentiveBalance = (db, args) => balanceOf(db, { ...args, incentive: true });

export async function commissionEntries(db, { tenantId, staffId, limit = 500, incentive = false }) {
  const { rows } = await db.query(
    `SELECT e.id, e.kind, e.amount, e.note, e."orderId", e."createdAt",
            o.token, o.customer->>'name' AS "customerName", o.items
       FROM staff_commission_entries e
       LEFT JOIN orders o ON o.id = e."orderId" AND o."tenantId" = e."tenantId"
      WHERE e."tenantId" = $1 AND e."staffId" = $2
        AND ${incentive ? `((COALESCE(e.note, '') LIKE 'incentive:%' AND o.id IS NOT NULL) OR e.kind = 'incentive_payout')` : `NOT (COALESCE(e.note, '') LIKE 'incentive:%' OR e.kind = 'incentive_payout')`}
      ORDER BY e."createdAt" DESC
      LIMIT $3`,
    [tenantId, staffId, limit],
  );

  return rows.map(({ items, ...entry }) => ({
    ...entry,
    services: (Array.isArray(items) ? items : [])
      .filter((item) => item?.staffId === staffId)
      .map((item) => (Number(item.qty) > 1 ? `${item.name} ×${item.qty}` : item.name))
      .filter(Boolean)
      .join(", "),
  }));
}

/** Pays out part or all of what is due. Refuses more than the balance. */
export async function payOutCommission(db, { tenantId, staffId, amount, note, method, userId, incentive = false }) {
  const pay = money(amount);
  const how = PAYOUT_METHODS.find((entry) => entry === method);

  if (!how) {
    const error = new Error("Choose how it was paid");
    error.status = 400;
    throw error;
  }

  const text = [how, String(note || "").trim()].filter(Boolean).join(" · ");

  if (!(pay > 0)) {
    const error = new Error("Enter an amount above zero");
    error.status = 400;
    throw error;
  }

  return withTransaction(db, async (client) => {
    const { rows: staff } = await client.query(
      `SELECT id FROM users WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`,
      [staffId, tenantId],
    );

    if (!staff[0]) {
      const error = new Error("Member not found");
      error.status = 404;
      throw error;
    }

    const { due } = await balanceOf(client, { tenantId, staffId, incentive });

    if (pay > due + 0.001) {
      const error = new Error(`Only ₹${due} is due. Reload and try again.`);
      error.status = 409;
      throw error;
    }

    await client.query(
      `INSERT INTO staff_commission_entries
         (id, "tenantId", "staffId", "orderId", kind, amount, note, "createdBy", "createdAt")
       VALUES ($1,$2,$3,NULL,$8,$4,$5,$6,$7)`,
      [
        uuid(),
        tenantId,
        staffId,
        -pay,
        text.slice(0, 300),
        userId,
        new Date().toISOString(),
        incentive ? "incentive_payout" : "payout",
      ],
    );

    return balanceOf(client, { tenantId, staffId, incentive });
  });
}
