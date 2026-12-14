/*
 * Splits the one sum paid for a bundle of features into an amount per feature,
 * in proportion to catalog price. The amounts are whole paise, never negative,
 * and always add up to what was paid.
 */
export function splitBundleAmount(prices, collected) {
  const weights = prices.map((price) => Math.max(0, Number(price) || 0));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const paise = Math.max(0, Math.round((Number(collected) || 0) * 100));

  let running = 0;
  let given = 0;

  return weights.map((weight, index) => {
    running += weight;
    /* With no prices to go by, the whole sum sits on the first feature. */
    const upTo = total > 0 ? Math.round((paise * running) / total) : paise;
    const share = index === weights.length - 1 ? paise - given : upTo - given;
    given += share;
    return share / 100;
  });
}
