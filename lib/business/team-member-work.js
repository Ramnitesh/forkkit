/*
 * One team member's work in a window: the services they were credited with
 * (their tagged lines and their share of each bill), billed and collected
 * totals, and the commission they earned. Used by the owner's member page and
 * by a member's own "My earnings".
 */
import { indiaWindowStart } from "@/lib/core/india-time.mjs";
import { commissionBalance } from "@/lib/business/staff-commission-ledger";
import { collectedOn, summariseWork } from "@/lib/business/team-member-details";
import { creditedShares } from "@/lib/business/staff-commission-math";

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;

export async function loadMemberWork(db, { tenantId, staffId, days, commissionRate }) {
  const since = indiaWindowStart(days).slice(0, 10);

  const [orders, period, balance] = await Promise.all([
    db.query(
      `SELECT id, mode, status, items, total, "paymentStatus", "paymentAmount", "paymentMethod",
              customer, "scheduledAt", "createdAt"
         FROM orders
        WHERE "tenantId" = $1 AND ("assignedStaffId" = $2 OR items @> $4::jsonb) AND "createdAt" >= $3
        ORDER BY "createdAt" DESC LIMIT 200`,
      [tenantId, staffId, since, JSON.stringify([{ staffId }])],
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) AS earned
         FROM staff_commission_entries
        WHERE "tenantId" = $1 AND "staffId" = $2
          AND kind IN ('earned', 'reversal') AND COALESCE(note, '') NOT LIKE 'incentive:%' AND "createdAt" >= $3
          AND ("orderId" IS NULL OR EXISTS (SELECT 1 FROM orders o WHERE o.id = "orderId" AND o."tenantId" = $1))`,
      [tenantId, staffId, since],
    ),
    commissionBalance(db, { tenantId, staffId }),
  ]);

  const shares = creditedShares(orders.rows, staffId);
  const hasRate = commissionRate !== null && commissionRate !== undefined;

  const records = shares.map((order) => ({
    id: order.id,
    mode: order.mode,
    status: order.status,
    tagged: order.tagged,
    items: order.lines.map((item) => ({
      name: item.name || item.title || "Item",
      qty: Number(item.qty ?? item.quantity ?? 1) || 1,
    })),
    total: Number(order.total) || 0,
    collected: collectedOn(order),
    paymentStatus: order.paymentStatus || "unpaid",
    paymentMethod: order.paymentMethod || null,
    customerName: order.customer?.name || null,
    scheduledAt: order.scheduledAt || null,
    createdAt: order.createdAt,
  }));

  return {
    records,
    work: {
      ...summariseWork(shares, commissionRate),
      commissionEarned: hasRate ? round2(period.rows[0]?.earned) : null,
      commissionDue: balance.due,
    },
  };
}
