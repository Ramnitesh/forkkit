import { normalizeOrderItems } from "./order-items.js";

/*
 * An order can be paid from a membership more than once: the owner adds a
 * forgotten item after the first draw and charges it to the same plan. Each
 * draw writes its own usage row, so what it records must be only what the
 * earlier draws have not already counted - otherwise the run's use count,
 * savings, spend and per-item limits would count the first items twice.
 */

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

/** What the order's earlier membership draws already recorded. */
export async function priorMembershipRecord(db, tenantId, orderId) {
  const { rows } = await db.query(
    `
      SELECT "itemsUsed", "discountAmount", "totalAmount"
      FROM membership_usages
      WHERE "tenantId" = $1 AND "orderId" = $2
    `,
    [tenantId, orderId],
  );

  const items = {};
  let discount = 0;
  let total = 0;

  for (const row of rows) {
    discount += Number(row.discountAmount || 0);
    total += Number(row.totalAmount || 0);

    for (const item of Array.isArray(row.itemsUsed) ? row.itemsUsed : []) {
      const key = String(item.productId || item.id || "");

      if (key) items[key] = (items[key] || 0) + Number(item.qty || 0);
    }
  }

  return { draws: rows.length, discount, total, items };
}

/**
 * The part of the order this draw is for: items beyond those already drawn,
 * the discount and bill not yet recorded. With no earlier draw it is the
 * whole order.
 */
export function newMembershipPart(before, prior) {
  const remaining = { ...prior.items };
  const itemsUsed = [];

  for (const item of normalizeOrderItems(before.items)) {
    const key = String(item.productId || item.id || "");
    const already = Math.min(Number(item.qty || 0), remaining[key] || 0);

    if (key) remaining[key] = (remaining[key] || 0) - already;

    const qty = Number(item.qty || 0) - already;

    if (qty > 0) {
      itemsUsed.push({
        productId: key,
        name: item.name || "",
        qty,
        amount: item.unitPrice * qty,
      });
    }
  }

  return {
    itemsUsed,
    discountAmount: Math.max(0, round(Number(before.membershipDiscount || 0) - prior.discount)),
    totalAmount: Math.max(0, round(Number(before.total || 0) - prior.total)),
  };
}
