/*
 * The arithmetic behind staff commission, kept free of imports so it can run
 * under plain Node in tests. See staff-commission.js for how it is used.
 */
import { pointsValueOf } from "../payments/points-value.js";

export const money = (value) => Math.round(Number(value || 0) * 100) / 100;

function isBillableLine(item) {
  return !(item?._resource || item?.resourceId);
}

/**
 * What each tagged staff member should have earned on `order`.
 * `rates` maps a staff id to a percent; `paidFraction` is how much of the
 * bill has been paid, 0 to 1. Returns a Map of staff id to amount.
 */
export function commissionTargets(order, rates, paidFraction) {
  const targets = new Map();
  const status = String(order?.status || "").toLowerCase();
  const paymentStatus = String(order?.paymentStatus || "").toLowerCase();

  if (!order || status === "cancelled" || paymentStatus === "refunded") {
    return targets;
  }

  const lines = (Array.isArray(order.items) ? order.items : []).filter(isBillableLine);
  const gross = (line) =>
    Math.max(0, Number(line.unitPrice || line.price || 0)) *
    Math.max(1, Math.floor(Number(line.qty) || 1));
  const itemsTotal = lines.reduce((sum, line) => sum + gross(line), 0);

  if (itemsTotal <= 0) return targets;

  const discounts =
    Number(order.manualDiscount || 0) +
    Number(order.membershipDiscount || 0) +
    pointsValueOf(order);
  const netFactor = Math.max(0, (itemsTotal - discounts) / itemsTotal);

  const share = Math.min(1, Math.max(0, Number(paidFraction) || 0));

  for (const line of lines) {
    /* A line with no tag belongs to the bill's assigned staff. */
    const staffId = String(line.staffId || order.assignedStaffId || "").trim();
    const rate = Number(rates.get(staffId));

    if (!staffId || !Number.isFinite(rate) || rate <= 0) continue;

    const earned = (gross(line) * netFactor * share * rate) / 100;

    targets.set(staffId, (targets.get(staffId) || 0) + earned);
  }

  for (const [staffId, amount] of targets) targets.set(staffId, money(amount));

  return targets;
}


/*
 * When a bill closes and moves to the owner, its untagged lines are tagged to
 * the staff member it was assigned to, so that person keeps the commission and
 * the bill stays visible to them. Resource lines and lines already tagged stay.
 */
export function tagUntaggedLines(items, staffId) {
  if (!staffId || !Array.isArray(items)) return { items, changed: false };

  let changed = false;

  const tagged = items.map((item) => {
    if (!item || item.staffId || isBillableLine(item) === false) return item;

    changed = true;

    return { ...item, staffId };
  });

  return { items: tagged, changed };
}
