/*
 * Redeemed points settle part of a bill without being part of `total`: the
 * order keeps its full total, the points figure sits in `discount`. Anything
 * that works out what is still owed reads it from here.
 *
 * Needs `total`, `discount` and `pointsRedeemed` on the order. Pure and
 * client-safe.
 */
export function pointsValueOf(order) {
  if (!(Number(order?.pointsRedeemed || 0) > 0)) return 0;
  return Math.max(0, Number(order.discount || 0));
}

/** `total` less redeemed points: what money, wallet and credit must cover. */
export function payableTotal(order) {
  return Math.max(0, Number(order?.total || 0) - pointsValueOf(order));
}

/**
 * What is left to collect: the payable total, less wallet money (which
 * includes any membership draw) and external money already recorded.
 * `paymentAmount` holds external money only, so nothing is subtracted twice.
 * The cap on a membership draw, whatever the record's paymentSource says.
 */
export function amountStillOwed(order) {
  const wallet = Math.max(0, Number(order?.walletApplied || 0));
  const external =
    String(order?.paymentStatus || "").toLowerCase() === "paid"
      ? Math.max(0, Number(order?.paymentAmount || 0))
      : 0;

  return Math.max(0, Math.round((payableTotal(order) - wallet - external) * 100) / 100);
}
