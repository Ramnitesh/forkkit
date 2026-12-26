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
export function commissionTargets(order, rates, paidFraction, lineFilter = null) {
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
    /* A line outside the filter earns nothing, but still counts in the bill the discounts are spread over. */
    if (lineFilter && !lineFilter(line)) continue;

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

/*
 * What to write to the ledger so each staff member's total for an order matches
 * `targets`. `held` is what the ledger already holds per staff. Returns
 * [{ staffId, amount, kind }] for every difference of a paisa or more, so a
 * repeat sync with nothing changed returns [].
 */
export function commissionAdjustments(targets, held, staffIds) {
  const out = [];

  for (const staffId of staffIds) {
    const diff = money((targets.get(staffId) || 0) - (held.get(staffId) || 0));

    if (Math.abs(diff) < 0.01) continue;

    out.push({ staffId, amount: diff, kind: diff > 0 ? "earned" : "reversal" });
  }

  return out;
}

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

/** The note on a ledger row earned from an outlet's revenue (a manager's cut), apart from tagged services. */
export const OUTLET_REVENUE_NOTE = "outlet revenue";

/**
 * What a manager earns on one bill of their outlet: `rate` percent of the bill after discounts,
 * before tax, in proportion to how much of it has been paid. A cancelled or refunded bill earns nothing.
 */
export function managerCommissionTarget(order, rate, paidFraction, lineFilter = null) {
  const status = String(order?.status || "").toLowerCase();
  const paymentStatus = String(order?.paymentStatus || "").toLowerCase();
  const percent = Number(rate);

  if (!order || status === "cancelled" || paymentStatus === "refunded" || !(percent > 0)) return 0;

  const itemsTotal = (Array.isArray(order.items) ? order.items : []).reduce(
    (sum, line) =>
      sum +
      Math.max(0, Number(line?.unitPrice || line?.price || 0)) * Math.max(1, Math.floor(Number(line?.qty) || 1)),
    0,
  );
  const discounts =
    Number(order.manualDiscount || 0) + Number(order.membershipDiscount || 0) + pointsValueOf(order);
  const share = Math.min(1, Math.max(0, Number(paidFraction) || 0));

  /* With a filter, only the chosen lines count, each carrying its share of the bill's discounts. */
  const counted = lineFilter
    ? (Array.isArray(order.items) ? order.items : [])
        .filter((line) => lineFilter(line))
        .reduce(
          (sum, line) =>
            sum +
            Math.max(0, Number(line?.unitPrice || line?.price || 0)) * Math.max(1, Math.floor(Number(line?.qty) || 1)),
          0,
        )
    : itemsTotal;
  const netFactor = itemsTotal > 0 ? Math.max(0, (itemsTotal - discounts) / itemsTotal) : 0;

  return money((counted * netFactor * share * percent) / 100);
}
