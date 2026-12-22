import { payableTotal } from "./points-value.js";
import { roundMoney } from "@/lib/orders/order-pricing";

export const ORDER_PAYMENT_METHODS = [
  "cash",
  "upi",
  "card",
  "membership",
  "other",
  /* Not money received: the part of the bill left on the customer's account. */
  "outstanding",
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
      ...(Number.isFinite(Date.parse(entry.at)) ? { at: new Date(entry.at).toISOString() } : {}),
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
      .filter(
        (payment) =>
          payment.method !== "membership" && payment.method !== "outstanding",
      )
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

  const duesCollected = Math.max(0, Number(order.duesCollected || 0));

  /* Cash taken for the customer's earlier dues is not this bill's payment. */
  const externalPaid =
    paymentStatus === "paid" && source !== "wallet" && source !== "membership"
      ? Math.max(0, Number(order.paymentAmount || 0) - duesCollected)
      : 0;

  /* A bill left on the customer's account is settled as far as this order goes. */
  const onAccount =
    paymentStatus === "paid"
      ? (Array.isArray(order.payments) ? order.payments : [])
          .filter((row) => row?.method === "outstanding")
          .reduce((sum, row) => sum + Math.max(0, Number(row.amount || 0)), 0)
      : 0;

  return roundMoney(walletPaid + externalPaid + onAccount);
}

/** Outstanding balance on a record - `total` minus what has been collected. */
export function orderBalanceDue(order) {
  const total = payableTotal(order);

  return roundMoney(Math.max(0, total - orderPaidTotal(order)));
}

/**
 * Split a record's collected money across its lines.
 *
 * A record stores one collected figure, not a payment per line, so the
 * register has to infer which lines that money settled. The lines' values
 * are scaled to the item portion of the bill (the total minus delivery,
 * which belongs to no single line) so tax and discounts ride along in
 * proportion, then the collected money is applied oldest-first.
 *
 * A line may also carry `baselineAmount`: the part of it that existed on
 * the last saved record. Money is matched to those saved portions before
 * any amount added since (a raised quantity or a new line), so increasing
 * one line cannot take the paid badge from another. Callers that omit it
 * keep the plain "apply to the whole line" behaviour.
 *
 * Returns a Map keyed by line id:
 *   { status: "paid" | "partial" | "unpaid", due, paid }
 * where `due` and `paid` are money figures for that line.
 */
export function orderLinePaymentStates({
  lines = [],
  total = 0,
  deliveryFee = 0,
  paidAmount = 0,
} = {}) {
  const states = new Map();
  const usable = Array.isArray(lines) ? lines : [];

  if (!usable.length) return states;

  const toCents = (value) => Math.round(Number(value || 0) * 100);

  const lineCents = usable.map((line) => Math.max(0, toCents(line.amount)));
  const subtotalCents = lineCents.reduce((sum, value) => sum + value, 0);
  const deliveryCents = Math.max(0, toCents(deliveryFee));

  if (subtotalCents <= 0) {
    for (const line of usable) {
      states.set(line.lineId, { status: "paid", due: 0, paid: 0 });
    }

    return states;
  }

  const itemTotalCents = Math.max(0, toCents(total) - deliveryCents);
  const paidForItemsCents = Math.min(
    itemTotalCents,
    Math.max(0, toCents(paidAmount) - deliveryCents),
  );

  const scale = itemTotalCents / subtotalCents;

  const dueCents = lineCents.map((value) => Math.round(value * scale));

  const savedCents = lineCents.map((value, index) => {
    const baseline = usable[index].baselineAmount;
    const capped =
      baseline === undefined || baseline === null
        ? value
        : Math.min(value, Math.max(0, toCents(baseline)));

    return Math.round(capped * scale);
  });

  const appliedCents = new Array(usable.length).fill(0);
  let remaining = paidForItemsCents;

  // Settle what was already on the saved record first...
  for (let index = 0; index < usable.length; index += 1) {
    const take = Math.max(0, Math.min(savedCents[index], remaining));
    appliedCents[index] += take;
    remaining -= take;
  }

  // ...then any money left over covers amounts added since.
  for (let index = 0; index < usable.length; index += 1) {
    const added = Math.max(0, dueCents[index] - savedCents[index]);
    const take = Math.max(0, Math.min(added, remaining));
    appliedCents[index] += take;
    remaining -= take;
  }

  usable.forEach((line, index) => {
    const due = dueCents[index];
    const paid = appliedCents[index];

    const status =
      due <= 0 || paid >= due ? "paid" : paid > 0 ? "partial" : "unpaid";

    states.set(line.lineId, {
      status,
      due: due / 100,
      paid: paid / 100,
    });
  });

  return states;
}
