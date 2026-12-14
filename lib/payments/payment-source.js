/**
 * Which pot settles a record.
 *
 * Kept distinct from `paymentType`, which stays the external rail
 * (UPI / Cash / Card / Other) because the invoice builder and the
 * customer's own order view both read it. Overloading it with wallet
 * pots would have leaked this concept into both.
 *
 * The default is "membership" on purpose: that is what every record did
 * before paymentSource existed, since the membership allowance is drawn
 * when an order completes. A record that never passes through the
 * dashboard - a customer checkout or a public booking - therefore keeps
 * the behaviour it has always had.
 */
export const PAYMENT_SOURCES = ["membership", "wallet", "external"];

export const DEFAULT_PAYMENT_SOURCE = "membership";

/** Coerce anything untrusted to a valid source, falling back to the default. */
export function normalizePaymentSource(value) {
  const source = String(value || "").trim().toLowerCase();

  return PAYMENT_SOURCES.includes(source) ? source : DEFAULT_PAYMENT_SOURCE;
}

/** True when the membership allowance should be drawn at completion. */
export function drawsMembershipAtCompletion(source) {
  return normalizePaymentSource(source) === "membership";
}
