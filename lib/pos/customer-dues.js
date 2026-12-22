/*
 * The customer's earlier outstanding that a new charge adds to its total.
 *
 * Only a fresh bill collects it, and only on an external method or Outstanding:
 * wallet and membership settle from their own balances, and a top-up, a
 * completed bill or a paid one is a different flow. Whatever is not paid stays
 * on the customer's account through an Outstanding row.
 */
export function previousDuesFor({ customer, paymentMode, blocked = false }) {
  if (blocked || !customer?.id) return 0;
  if (paymentMode === "membership" || paymentMode === "wallet") return 0;

  const owed = Number(customer.outstandingAmount || 0);

  return owed > 0.009 ? Math.round(owed * 100) / 100 : 0;
}
