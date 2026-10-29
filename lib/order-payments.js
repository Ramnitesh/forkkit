import { roundMoney } from "@/lib/order-pricing";

export const ORDER_PAYMENT_METHODS = [
  "cash",
  "upi",
  "card",
  "membership",
  "other",
];

export function normalizeOrderPayments(value) {
  if (value === undefined) {
    return { ok: true, payments: [] };
  }

  if (!Array.isArray(value)) {
    return { ok: false, error: "Payments must be a list" };
  }

  if (value.length > 20) {
    return { ok: false, error: "Too many payment rows" };
  }

  const payments = [];

  for (const entry of value) {
    if (!entry || typeof entry !== "object") {
      return { ok: false, error: "Invalid payment row" };
    }

    const method = String(entry.method || "")
      .trim()
      .toLowerCase();

    if (!ORDER_PAYMENT_METHODS.includes(method)) {
      return { ok: false, error: "Invalid payment method" };
    }

    const amount = roundMoney(Number(entry.amount));

    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: "Payment amounts must be greater than zero" };
    }

    const tendered = roundMoney(Number(entry.tendered));
    const change = roundMoney(Number(entry.change));

    payments.push({
      method,
      amount,
      ...(Number.isFinite(tendered) && tendered > 0
        ? { tendered: roundMoney(Math.max(tendered, amount)) }
        : {}),
      ...(Number.isFinite(change) && change > 0
        ? { change: roundMoney(change) }
        : {}),
      ...(String(entry.reference || "").trim()
        ? { reference: String(entry.reference).trim().slice(0, 120) }
        : {}),
    });
  }

  return { ok: true, payments };
}

export function paymentsTotal(payments = []) {
  return roundMoney(
    payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
  );
}

export function externalPaymentsTotal(payments = []) {
  return roundMoney(
    payments
      .filter((payment) => payment.method !== "membership")
      .reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
  );
}

/**
 * Money the record has actually collected.
 *
 * Two rails, and they are not interchangeable:
 *
 *   walletApplied   money that has LEFT a stored balance - a general-wallet
 *                   draw at the counter or the membership allowance drawn
 *                   when the record completed. The draw commits on its own,
 *                   so this is a receipt whatever the status says.
 *
 *   paymentAmount   the external (cash / UPI / card) figure. It only counts
 *                   as collected once `paymentStatus` says `paid`, and only
 *                   when the record's source is `external`: on the wallet
 *                   pots the amount field is a declaration, while the money
 *                   lives in `walletApplied`.
 *
 * Shared so the register and the server answer "how much is still owed"
 * the same way. A completed record is not automatically settled - it can
 * still be carrying an unpaid bill, and those two states must not be
 * confused when deciding whether more money may be collected.
 */
export function orderPaidTotal(order) {
  if (!order) return 0;

  const walletPaid = Math.max(0, Number(order.walletApplied || 0));

  const paymentStatus = String(order.paymentStatus || "unpaid")
    .trim()
    .toLowerCase();

  const source = String(order.paymentSource || "membership")
    .trim()
    .toLowerCase();

  const externalPaid =
    paymentStatus === "paid" && source !== "wallet" && source !== "membership"
      ? Math.max(0, Number(order.paymentAmount || 0))
      : 0;

  return roundMoney(walletPaid + externalPaid);
}

/** Outstanding balance on a record - `total` minus what has been collected. */
export function orderBalanceDue(order) {
  const total = Math.max(0, Number(order?.total || 0));

  return roundMoney(Math.max(0, total - orderPaidTotal(order)));
}
