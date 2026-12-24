/*
 * Payment status of an invoice, worked out from the order behind it and the
 * customer's account. No money moves here and nothing new is stored but the
 * due date.
 *
 *   paid        nothing left to collect
 *   part        some collected, the rest of the bill still open
 *   unpaid      nothing collected
 *   on_account  the bill was put on the customer's account (the Outstanding
 *               payment method) and the customer still owes it
 *   none        credit notes and cancelled documents
 *
 * A customer's dues are one running figure (customers."outstandingAmount"), not
 * one per bill. To say which invoice it belongs to, the figure is laid over the
 * customer's on-account invoices newest first: their payments clear the oldest
 * bills first, so what is still owed sits on the most recent ones.
 */
import { orderBalanceDue } from "../payments/order-payments.js";
import { outstandingRowsTotal } from "../payments/customer-outstanding.js";

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The calendar day (YYYY-MM-DD) in India for a moment. */
export function istDay(value = new Date()) {
  const at = new Date(value).getTime();

  return new Date((Number.isFinite(at) ? at : Date.now()) + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The due date for an invoice issued at `issuedAt`, or null when no terms are set. */
export function dueDateFor(settings, issuedAt) {
  const days = settings?.paymentTermsDays;

  if (days === null || days === undefined) return null;

  const base = Date.parse(`${istDay(issuedAt)}T00:00:00Z`);

  return new Date(base + Number(days) * DAY_MS).toISOString().slice(0, 10);
}

/** The part of an order's bill left on the customer's account. */
export function onAccountOf(order) {
  if (String(order?.paymentStatus || "").toLowerCase() !== "paid") return 0;

  return outstandingRowsTotal(order?.payments);
}

/** Whole days from `due` to `today`, 0 when not late. */
export function daysLate(dueDate, today) {
  if (!dueDate || !today || today <= dueDate) return 0;

  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / DAY_MS);
}

/**
 * @param {Array<{ invoice: object, order: object }>} rows
 * @param {Map<string, number>} outstandingByCustomer customers."outstandingAmount" by customer id
 * @param {string} today YYYY-MM-DD
 * @returns {Map<string, object>} invoice id -> { status, paid, due, overdue, daysOverdue, dueDate }
 */
export function invoicePaymentStates(rows, outstandingByCustomer = new Map(), today = istDay()) {
  const states = new Map();
  const live = (row) => row.invoice.status === "issued" && row.invoice.docType !== "credit_note";

  /* Newest on-account invoice of each customer takes the owed figure first. */
  const byCustomer = new Map();

  for (const row of rows.filter(live)) {
    const customerId = row.invoice.customerId;

    if (!customerId || onAccountOf(row.order) <= 0) continue;
    if (!byCustomer.has(customerId)) byCustomer.set(customerId, []);

    byCustomer.get(customerId).push(row);
  }

  const onAccountLeft = new Map();

  for (const [customerId, list] of byCustomer) {
    let remaining = money(outstandingByCustomer.get(customerId) || 0);

    list.sort((a, b) => String(b.invoice.issuedAt).localeCompare(String(a.invoice.issuedAt)));

    for (const row of list) {
      const share = Math.min(remaining, onAccountOf(row.order));

      onAccountLeft.set(row.invoice.id, money(share));
      remaining = money(remaining - share);
    }
  }

  for (const row of rows) {
    const { invoice, order } = row;
    const dueDate = invoice.dueDate || null;

    if (!live(row)) {
      states.set(invoice.id, { status: "none", paid: 0, due: 0, overdue: false, daysOverdue: 0, dueDate });
      continue;
    }

    const direct = orderBalanceDue(order);
    const onAccount = onAccountLeft.get(invoice.id) || 0;
    const due = money(direct + onAccount);
    const total = money(invoice.total);
    const paid = money(Math.max(0, total - due));
    const late = due > 0.005 ? daysLate(dueDate, today) : 0;

    let status = "paid";

    if (due > 0.005) status = direct <= 0.005 ? "on_account" : paid > 0.005 ? "part" : "unpaid";

    states.set(invoice.id, { status, paid, due: due > 0.005 ? due : 0, overdue: late > 0, daysOverdue: late, dueDate });
  }

  return states;
}
