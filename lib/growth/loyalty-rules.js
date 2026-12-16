/* Pure loyalty maths: no database, safe to unit test. */

/**
 * Points earned for an order total, per the tenant's pointsRate
 * (points per 100 spent).
 */
export function computePointsEarned(total, pointsRate, minOrderToEarn = 0) {
  const rate = Math.max(0, Math.floor(Number(pointsRate || 0)));

  if (rate <= 0) return 0;
  if (Number(total || 0) < Number(minOrderToEarn || 0)) return 0;

  return Math.floor((Number(total || 0) / 100) * rate);
}

/**
 * Discount value for redeeming N points.
 */
export function computePointsDiscount(points, pointValue) {
  const value = Math.max(0, Number(pointValue || 1));

  return Math.max(0, Math.floor(Number(points || 0))) * value;
}

/**
 * Points actually usable on an order of `total`, given the tenant's rules:
 * redemption on/off, minimum points, and the share of the order points may cover.
 * Returns { points, discount }; points is 0 when the rules do not allow it.
 */
export function resolvePointsRedemption(requestedPoints, total, loyalty) {
  const none = { points: 0, discount: 0 };
  const requested = Math.max(0, Math.floor(Number(requestedPoints || 0)));

  if (requested <= 0 || !loyalty?.redeemEnabled || !(loyalty.pointValue > 0)) return none;
  if (requested < (loyalty.minRedeemPoints || 0)) return none;

  const cap = (Number(total || 0) * Number(loyalty.maxRedeemPercent ?? 100)) / 100;
  const discount = Math.min(computePointsDiscount(requested, loyalty.pointValue), cap);

  if (discount <= 0) return none;

  /* Capped: dividing fractions can round up past what was asked. */
  const points = Math.min(requested, Math.ceil(discount / loyalty.pointValue));

  return { points, discount };
}
