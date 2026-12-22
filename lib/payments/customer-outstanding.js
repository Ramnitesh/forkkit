/*
 * What a customer owes ("outstanding"), kept in customers."outstandingAmount".
 *
 * A bill can be put on the customer's account with the Outstanding payment
 * method: the order is Paid, and the unpaid part is a payment row with method
 * "outstanding". A later charge adds the customer's outstanding to its total;
 * the part it clears is stored on that order as `duesCollected`.
 *
 * So an order moves the customer's figure by
 *     outstanding rows  -  duesCollected
 * and a cancelled order moves it by nothing. Edits apply only the difference
 * between the order before and after, so repeating a save never double counts.
 */
import { v4 as uuid } from "uuid";

const cents = (value) => Math.round(Number(value || 0) * 100);
const money = (value) => Math.round(Number(value || 0) * 100) / 100;

/** The part of an order's bill left on the customer's account. */
export function outstandingRowsTotal(payments) {
  const rows = Array.isArray(payments) ? payments : [];

  return money(
    rows
      .filter((row) => row?.method === "outstanding")
      .reduce((sum, row) => sum + Math.max(0, Number(row.amount || 0)), 0),
  );
}

export function duesCollectedOf(order) {
  return money(Math.max(0, Number(order?.duesCollected || 0)));
}

/** How much this order adds to its customer's outstanding (negative: takes off). */
export function outstandingEffect(order) {
  if (!order || String(order.status || "").toLowerCase() === "cancelled") {
    return 0;
  }

  return money(outstandingRowsTotal(order.payments) - duesCollectedOf(order));
}

/** True when an order, or a request body, carries anything outstanding. */
export function carriesOutstanding(source) {
  return (
    outstandingRowsTotal(source?.payments) > 0 || duesCollectedOf(source) > 0
  );
}

/**
 * Moves one customer's outstanding by `delta`, inside the caller's transaction,
 * and writes the history row. The row is locked first, so two charges for the
 * same customer cannot both clear the same dues. The figure never goes below 0.
 *
 * `clearing` is how much of the customer's existing outstanding this change
 * takes off on purpose (dues collected, a manual collection): it may not be
 * more than the customer owes right now.
 */
export async function moveCustomerOutstanding(
  client,
  { tenantId, customerId, delta, clearing = 0, kind, orderId = null, method = null, note = null, userId = null },
) {
  const { rows } = await client.query(
    `SELECT "outstandingAmount" FROM customers
      WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`,
    [customerId, tenantId],
  );

  if (!rows[0]) {
    const error = new Error("Customer not found");
    error.status = 404;
    throw error;
  }

  const current = money(rows[0].outstandingAmount);

  if (cents(clearing) > cents(current)) {
    const error = new Error(
      "This customer's outstanding changed. Reopen the payment and try again.",
    );
    error.status = 409;
    throw error;
  }

  const next = Math.max(0, money(current + delta));

  await client.query(
    `UPDATE customers SET "outstandingAmount" = $1
      WHERE id = $2 AND "tenantId" = $3`,
    [next, customerId, tenantId],
  );
  await client.query(
    `INSERT INTO customer_outstanding_entries
       (id, "tenantId", "customerId", "orderId", kind, amount, "balanceAfter",
        method, note, "createdBy", "createdAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      uuid(),
      tenantId,
      customerId,
      orderId,
      kind,
      money(next - current),
      next,
      method,
      note ? String(note).slice(0, 300) : null,
      userId,
      new Date().toISOString(),
    ],
  );

  return next;
}

/**
 * Applies what an order edit changed, from the order before and after it.
 * Moves each affected customer once; a customer swap reverses the old one.
 */
export async function applyOrderOutstandingChange(
  client,
  { tenantId, orderId, before, after, userId },
) {
  const changes = new Map();
  const add = (customerId, delta, clearing) => {
    if (!customerId) return;
    const entry = changes.get(customerId) || { delta: 0, clearing: 0 };
    entry.delta = money(entry.delta + delta);
    entry.clearing = money(entry.clearing + clearing);
    changes.set(customerId, entry);
  };

  const beforeDues = String(before.status || "").toLowerCase() === "cancelled" ? 0 : duesCollectedOf(before);
  const afterDues = String(after.status || "").toLowerCase() === "cancelled" ? 0 : duesCollectedOf(after);

  add(before.customerId, -outstandingEffect(before), 0);
  add(after.customerId, outstandingEffect(after), 0);

  /* Dues newly cleared on this save must exist on the customer now. */
  const sameCustomer = before.customerId === after.customerId;
  const newlyCleared = Math.max(0, afterDues - (sameCustomer ? beforeDues : 0));
  if (after.customerId && newlyCleared > 0) {
    const entry = changes.get(after.customerId) || { delta: 0, clearing: 0 };
    entry.clearing = money(newlyCleared);
    changes.set(after.customerId, entry);
  }

  /* The history says why a figure moved when it was not a payment. */
  const wasCancelled = String(before.status || "").toLowerCase() === "cancelled";
  const isCancelled = String(after.status || "").toLowerCase() === "cancelled";
  const note =
    isCancelled && !wasCancelled
      ? "Bill cancelled"
      : wasCancelled && !isCancelled
        ? "Bill reopened"
        : null;

  for (const [customerId, { delta, clearing }] of changes) {
    if (Math.abs(delta) < 0.005 && clearing < 0.005) continue;

    await moveCustomerOutstanding(client, {
      tenantId,
      customerId,
      delta,
      clearing,
      kind: "order",
      orderId,
      note,
      userId,
    });
  }
}
