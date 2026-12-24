/*
 * Database side of invoice payment tracking: which invoices still have money
 * to collect, and their payment state. The rules themselves are in
 * invoice-payment.js.
 */
import { invoicePaymentStates, istDay } from "./invoice-payment.js";

const SELECT_ROWS = `
  SELECT
    i.id, i."customerId", i.status, i."docType", i."issuedAt", i."dueDate", i.total,
    o.payments, o."paymentStatus", o."paymentAmount", o."walletApplied", o."paymentSource",
    o."duesCollected", o.total AS "orderTotal", o.discount AS "orderDiscount", o."pointsRedeemed"
  FROM invoices i
  JOIN orders o ON o.id = i."orderId"
  WHERE i."tenantId" = $1
    AND i.status = 'issued'
    AND i."docType" <> 'credit_note'
`;

/* Not simply paid in full: the order is unpaid or part-paid, or carries a bill put on the customer's account. */
const IS_OPEN = `(
  lower(coalesce(o."paymentStatus", 'unpaid')) <> 'paid'
  OR o.payments::text LIKE '%"outstanding"%'
)`;

/** Every issued invoice of a business that still has money to collect, newest first, capped. */
const OPEN_ROWS = `${SELECT_ROWS} AND ${IS_OPEN} ORDER BY i."issuedAt" DESC LIMIT 2000`;

/* One invoice, plus the customer's other open bills (the owed figure is laid over them). */
const ONE_INVOICE_ROWS = `${SELECT_ROWS} AND (i.id = $2 OR (i."customerId" = $3 AND ${IS_OPEN})) ORDER BY i."issuedAt" DESC LIMIT 500`;

const round = (value) => Math.round(value * 100) / 100;

function toRow(row) {
  return {
    invoice: {
      id: row.id,
      customerId: row.customerId,
      status: row.status,
      docType: row.docType,
      issuedAt: row.issuedAt,
      dueDate: row.dueDate,
      total: row.total,
    },
    order: {
      payments: row.payments,
      paymentStatus: row.paymentStatus,
      paymentAmount: row.paymentAmount,
      walletApplied: row.walletApplied,
      paymentSource: row.paymentSource,
      duesCollected: row.duesCollected,
      total: row.orderTotal,
      discount: row.orderDiscount,
      pointsRedeemed: row.pointsRedeemed,
    },
  };
}

/**
 * Payment state of every invoice that still has something to collect.
 * @returns {Promise<{ states: Map<string, object>, open: object[], outstanding: number,
 *   overdueCount: number, overdueAmount: number }>}
 */
export async function loadReceivables(db, tenantId, today = istDay()) {
  const { rows } = await db.query(OPEN_ROWS, [tenantId]);
  const customerIds = [...new Set(rows.map((row) => row.customerId).filter(Boolean))];
  const owed = new Map();

  if (customerIds.length) {
    const { rows: customers } = await db.query(
      `SELECT id, "outstandingAmount" FROM customers WHERE "tenantId" = $1 AND id = ANY($2::text[])`,
      [tenantId, customerIds],
    );

    for (const customer of customers) owed.set(customer.id, Number(customer.outstandingAmount || 0));
  }

  const states = invoicePaymentStates(rows.map(toRow), owed, today);
  const open = [...states.entries()].filter(([, state]) => state.due > 0).map(([id, state]) => ({ id, ...state }));
  const overdue = open.filter((state) => state.overdue);

  return {
    states,
    open,
    outstanding: round(open.reduce((sum, state) => sum + state.due, 0)),
    overdueCount: overdue.length,
    overdueAmount: round(overdue.reduce((sum, state) => sum + state.due, 0)),
  };
}

/** The payment state of one invoice (for its PDF and public page). */
export async function loadInvoicePayment(db, tenantId, invoice, today = istDay()) {
  const { rows } = await db.query(ONE_INVOICE_ROWS, [tenantId, invoice.id, invoice.customerId || null]);
  const owed = new Map();

  if (invoice.customerId) {
    const { rows: customers } = await db.query(
      `SELECT "outstandingAmount" FROM customers WHERE "tenantId" = $1 AND id = $2`,
      [tenantId, invoice.customerId],
    );

    owed.set(invoice.customerId, Number(customers[0]?.outstandingAmount || 0));
  }

  const states = invoicePaymentStates(rows.map(toRow), owed, today);

  return states.get(invoice.id) || stateFor({ states }, invoice);
}

/** Same, but a failed lookup gives null: a page or PDF still shows without the balance. */
export async function loadInvoicePaymentSafe(db, tenantId, invoice) {
  try {
    return await loadInvoicePayment(db, tenantId, invoice);
  } catch (error) {
    console.error("Invoice payment state failed:", error);

    return null;
  }
}

const SETTLED = { status: "paid", paid: 0, due: 0, overdue: false, daysOverdue: 0 };

/** The state to show for one listed invoice: its computed state, or paid in full. */
export function stateFor(receivables, invoice) {
  const found = receivables.states.get(invoice.id);

  if (found) return found;

  const dueDate = invoice.dueDate || null;

  if (invoice.status !== "issued" || invoice.docType === "credit_note") return { ...SETTLED, status: "none", dueDate };

  return { ...SETTLED, paid: Number(invoice.total || 0), dueDate };
}
