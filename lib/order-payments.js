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
