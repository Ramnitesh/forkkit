import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb";
import { getTenantEnabledModules } from "../growth/wallet";
import { normalizeOrderItems } from "./order-items";

/* =========================================================
   PLAN GATE
========================================================= */

export async function tenantHasInvoices(tenantId) {
  const modules = await getTenantEnabledModules(tenantId);

  return modules.includes("invoices");
}

// Re-exported so server-side callers can keep importing it from here.
export { buildInvoiceShareUrl } from "./invoice-share";

/* =========================================================
   NUMBER SEQUENCE
========================================================= */

/**
 * Next invoice number for a tenant, per day: INV-181126-0001.
 *
 * Uses COUNT(*) + a unique index on (tenantId, number) as the race
 * fallback: if two invoices generate the same number concurrently, the
 * second insert fails and the caller retries with +1.
 */
async function generateInvoiceNumber(db, tenantId) {
  const now = new Date();

  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear()).slice(-2);

  const prefix = `INV-${day}${month}${year}-`;

  const { rows } = await db.query(
    `
      SELECT COUNT(*)::int AS count
      FROM invoices
      WHERE "tenantId" = $1
        AND number LIKE $2
    `,
    [tenantId, `${prefix}%`],
  );

  const base = Number(rows[0]?.count || 0);

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = `${prefix}${String(base + attempt + 1).padStart(4, "0")}`;

    const { rows: clash } = await db.query(
      `
        SELECT 1 FROM invoices
        WHERE "tenantId" = $1 AND number = $2
        LIMIT 1
      `,
      [tenantId, candidate],
    );

    if (!clash.length) {
      return candidate;
    }
  }

  /*
   * Extremely unlikely fallback - timestamp suffix keeps it unique.
   */
  return `${prefix}${Date.now().toString().slice(-6)}`;
}

/* =========================================================
   CREATE INVOICE FOR ORDER
========================================================= */

/**
 * Create an invoice snapshot for a completed order.
 *
 * Idempotent: returns the existing invoice when one already exists for
 * the order. Safe to call on every completion transition and from the
 * read-only backfill paths in the customer APIs.
 *
 * A receipt for money actually taken is not an optional add-on: every
 * completed order gets an invoice row so the POS header and the customer
 * account can always show it. The paid `invoices` feature still controls
 * the dedicated management screen and delivery options; it deliberately
 * does NOT decide whether a paid order is allowed a receipt.
 *
 * Returns { ok, invoice } or { ok: false, reason: 'missing' }.
 */
export async function createInvoiceForOrder(tenantId, orderId) {
  await ensureSchema();

  const db = getDb();

  /*
   * Idempotency check first.
   */
  const { rows: existing } = await db.query(
    `
      SELECT * FROM invoices
      WHERE "orderId" = $1
      LIMIT 1
    `,
    [orderId],
  );

  if (existing[0]) {
    /*
     * Order was re-completed after cancellation - re-activate the
     * cancelled invoice. Numbers are never reused, so this is the
     * same invoice coming back to life.
     */
    if (existing[0].status === "cancelled") {
      const { rows: revived } = await db.query(
        `
          UPDATE invoices
          SET status = 'issued', "cancelledAt" = NULL
          WHERE "orderId" = $1
          RETURNING *
        `,
        [orderId],
      );

      return { ok: true, invoice: revived[0] || existing[0], existing: true };
    }

    return { ok: true, invoice: existing[0], existing: true };
  }

  const { rows: orderRows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        "customerId",
        customer,
        items,
        subtotal,
        "deliveryFee",
        discount,
        "membershipDiscount",
        "membershipApplied",
        "manualDiscount",
        "taxRate",
        "taxAmount",
        payments,
        total,
        mode,
        status,
        "createdAt"
      FROM orders
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [orderId, tenantId],
  );

  const order = orderRows[0];

  if (!order) {
    return { ok: false, reason: "missing" };
  }

  const number = await generateInvoiceNumber(db, tenantId);

  const now = new Date().toISOString();

  /*
   * Total final discount (membership + points): the difference between
   * the pre-discount price (subtotal + delivery) and the final total.
   * membershipDiscount is snapshotted separately so the invoice can
   * itemize "paid via membership amount".
   */
  const finalDiscount = Math.max(
    0,
    Number(order.subtotal || 0) +
      Number(order.deliveryFee || 0) +
      Number(order.taxAmount || 0) -
      Number(order.total || 0),
  );

  try {
    const { rows: inserted } = await db.query(
      `
        INSERT INTO invoices (
          id,
          "tenantId",
          "orderId",
          "customerId",
          number,
          status,
          customer,
          items,
          subtotal,
          "deliveryFee",
          discount,
          "membershipDiscount",
          "membershipApplied",
          "manualDiscount",
          "taxRate",
          "taxAmount",
          payments,
          total,
          mode,
          "issuedAt",
          "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, 'issued', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $19)
        RETURNING *
      `,
      [
        uuid(),
        tenantId,
        order.id,
        order.customerId || null,
        number,
        jsonSafe(order.customer),
        /*
         * Normalized so an invoice raised from a booking written before
         * the booking route stored canonical lines ({ name, price } - no
         * qty, no unitPrice) does not print "undefined × ..." and a ₹0
         * line total on the customer's copy. See lib/orders/order-items.js.
         */
        jsonSafe(normalizeOrderItems(order.items)),
        Number(order.subtotal || 0),
        Number(order.deliveryFee || 0),
        finalDiscount,
        Number(order.membershipDiscount || 0),
        order.membershipApplied === undefined ? null : order.membershipApplied,
        Number(order.manualDiscount || 0),
        Number(order.taxRate || 0),
        Number(order.taxAmount || 0),
        jsonSafe(Array.isArray(order.payments) ? order.payments : []),
        Number(order.total || 0),
        order.mode || null,
        now,
      ],
    );

    return { ok: true, invoice: inserted[0] };
  } catch (error) {
    /*
     * Unique violation on orderId - a concurrent completion created it.
     */
    if (error?.code === "23505") {
      const { rows: race } = await db.query(
        `
          SELECT * FROM invoices
          WHERE "orderId" = $1
          LIMIT 1
        `,
        [orderId],
      );

      if (race[0]) {
        return { ok: true, invoice: race[0], existing: true };
      }
    }

    throw error;
  }
}

/**
 * Mark an order's invoice cancelled (order was cancelled after
 * completion). Keeps the record for audit; numbers are never reused.
 */
export async function cancelInvoiceForOrder(tenantId, orderId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      UPDATE invoices
      SET status = 'cancelled',
          "cancelledAt" = $1
      WHERE "orderId" = $2
        AND "tenantId" = $3
        AND status = 'issued'
      RETURNING id, number
    `,
    [new Date().toISOString(), orderId, tenantId],
  );

  return rows[0] || null;
}

/* =========================================================
   HELPERS
========================================================= */

function jsonSafe(value) {
  if (value === undefined || value === null) return null;

  return typeof value === "object" ? JSON.stringify(value) : value;
}
