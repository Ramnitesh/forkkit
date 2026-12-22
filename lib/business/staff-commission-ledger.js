/*
 * A staff member's commission balance and payouts, from staff_commission_entries.
 * Earned and reversed rows come from syncing orders (staff-commission.js);
 * a payout is a negative row written here.
 */
import { v4 as uuid } from "uuid";

import { withTransaction } from "@/lib/core/transaction.mjs";
import { money } from "./staff-commission-math.js";

export async function commissionBalance(db, { tenantId, staffId }) {
  const { rows } = await db.query(
    `SELECT
       COALESCE(SUM(amount) FILTER (WHERE kind IN ('earned', 'reversal')), 0) AS earned,
       COALESCE(-SUM(amount) FILTER (WHERE kind = 'payout'), 0) AS "paidOut"
     FROM staff_commission_entries
     WHERE "tenantId" = $1 AND "staffId" = $2`,
    [tenantId, staffId],
  );
  const earned = money(rows[0]?.earned);
  const paidOut = money(rows[0]?.paidOut);

  return { earned, paidOut, due: money(earned - paidOut) };
}

export async function commissionEntries(db, { tenantId, staffId, limit = 500 }) {
  const { rows } = await db.query(
    `SELECT e.id, e.kind, e.amount, e.note, e."orderId", e."createdAt",
            o.token, o.customer->>'name' AS "customerName", o.items
       FROM staff_commission_entries e
       LEFT JOIN orders o ON o.id = e."orderId" AND o."tenantId" = e."tenantId"
      WHERE e."tenantId" = $1 AND e."staffId" = $2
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
export async function payOutCommission(db, { tenantId, staffId, amount, note, userId }) {
  const pay = money(amount);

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

    const { due } = await commissionBalance(client, { tenantId, staffId });

    if (pay > due + 0.001) {
      const error = new Error(`Only ₹${due} is due. Reload and try again.`);
      error.status = 409;
      throw error;
    }

    await client.query(
      `INSERT INTO staff_commission_entries
         (id, "tenantId", "staffId", "orderId", kind, amount, note, "createdBy", "createdAt")
       VALUES ($1,$2,$3,NULL,'payout',$4,$5,$6,$7)`,
      [
        uuid(),
        tenantId,
        staffId,
        -pay,
        note ? String(note).slice(0, 300) : null,
        userId,
        new Date().toISOString(),
      ],
    );

    return commissionBalance(client, { tenantId, staffId });
  });
}
