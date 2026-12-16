/*
 * Which lines a membership plan covers, and what it takes off a bill.
 *
 * Pure and client-safe: the server charge and the cart and booking previews
 * all use these, so the figure a customer is shown is the figure billed.
 */

/** Same id order as lib/storefront/storefront-pricing.js. */
export const lineProductId = (line) =>
  String(line?.productId || line?.catalogId || line?.id || "").trim();

const lineQty = (line) => Math.max(1, Math.floor(Number(line?.qty || 1)));

const lineAmount = (line) => Number(line?.unitPrice ?? line?.price ?? 0) * lineQty(line);

/**
 * A plan with a prepaid balance stops discounting when the balance is spent.
 * A free plan (nothing paid) has no balance to run out of. A shared run is
 * always limited to what that member funded.
 */
export function isBalanceCapped({ isShared, contributed }) {
  return Boolean(isShared) || Number(contributed || 0) > 0;
}

export function capToBalance(discount, { isShared, contributed, remaining }) {
  if (!isBalanceCapped({ isShared, contributed })) return discount;
  return Math.min(discount, Math.max(0, Number(remaining || 0)));
}

/** The first line that would pass the plan's per-item limit, or null. */
export function findOverLimitLine(lines, maxUsesPerItem, usedCounts = {}) {
  const max = Math.max(0, Math.floor(Number(maxUsesPerItem || 0)));
  if (!max) return null;

  const wanted = {};

  for (const line of lines) {
    const id = lineProductId(line);
    wanted[id] = (wanted[id] || 0) + lineQty(line);
    if ((Number(usedCounts[id]) || 0) + wanted[id] > max) return line;
  }

  return null;
}

/**
 * Preview for the storefront. `membership` is `myMembership` from
 * GET /api/tenant/:slug/membership; coveredProductIds null means everything.
 *
 * Returns { discount, coveredCount, reason }.
 */
export function estimateDiscount(lines, membership) {
  const none = (reason) => ({ discount: 0, coveredCount: 0, reason });
  const list = Array.isArray(lines) ? lines : [];

  if (!membership || !list.length) return none("");

  if (
    isBalanceCapped(membership) &&
    Number(membership.remaining || 0) <= 0
  ) {
    return none("Your membership balance is fully used");
  }

  if (
    membership.usesRemaining !== null &&
    membership.usesRemaining !== undefined &&
    Number(membership.usesRemaining) <= 0
  ) {
    return none("You've used all the visits on your plan");
  }

  const covered = Array.isArray(membership.coveredProductIds)
    ? new Set(membership.coveredProductIds.map(String))
    : null;

  const eligible = covered
    ? list.filter((line) => covered.has(lineProductId(line)))
    : list;

  if (!eligible.length) return none("Nothing here is covered by your plan");

  const over = findOverLimitLine(eligible, membership.maxUsesPerItem, membership.itemUses);
  if (over) return none(`Usage limit reached for ${over.name || "an included item"}`);

  const percent = Math.min(100, Math.max(0, Number(membership.discountPercent || 0)));
  const base = eligible.reduce((sum, line) => sum + lineAmount(line), 0);
  const discount = capToBalance(Math.min(base, Math.round((base * percent) / 100)), membership);

  return { discount, coveredCount: eligible.length, reason: "" };
}
