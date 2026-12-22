/*
 * One team member's work in a window: the services they were credited with
 * (their tagged lines and their share of each bill), billed and collected
 * totals, and the commission they earned. Used by the owner's member page and
 * by a member's own "My earnings".
 */
import { commissionBalance } from "@/lib/business/staff-commission-ledger";
import { collectedOn, summariseWork } from "@/lib/business/team-member-details";

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;

/** Credits a member with their tagged lines and share of a bill; older bills go whole to the assigned staff. */
export function creditedShares(orders, staffId) {
  return orders.map((order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const gross = (item) =>
      (Number(item.unitPrice ?? item.price) || 0) * (Number(item.qty ?? item.quantity ?? 1) || 1);
    const mine = items.filter((item) => item.staffId === staffId);

    if (!mine.length) return { ...order, lines: items, tagged: false };

    const all = items.reduce((sum, item) => sum + gross(item), 0);
    const ratio = all > 0 ? mine.reduce((sum, item) => sum + gross(item), 0) / all : 1;

    return {
      ...order,
      total: (Number(order.total) || 0) * ratio,
      paymentAmount: (Number(order.paymentAmount) || 0) * ratio,
      lines: mine,
      tagged: true,
    };
  });
}

export async function loadMemberWork(db, { tenantId, staffId, days, commissionRate }) {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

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
          AND kind IN ('earned', 'reversal') AND "createdAt" >= $3`,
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
