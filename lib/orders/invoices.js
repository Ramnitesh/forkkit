import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb";
import { withTransaction } from "../core/transaction.mjs";
import { getTenantEnabledModules } from "../growth/wallet";
import { billableItems, normalizeOrderItems } from "./order-items";
import { buildInvoiceTax } from "./invoice-tax.js";
import { allocateInvoiceNumber } from "./invoice-numbering.js";
import { dueDateFor } from "./invoice-payment.js";
import { normalizeTaxSettings, sellerSnapshot } from "./gst/tax-settings.js";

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
   CREATE INVOICE FOR ORDER
========================================================= */

const ORDER_COLUMNS = `
  id, "tenantId", "customerId", customer, items, subtotal, "deliveryFee",
  discount, "membershipDiscount", "membershipApplied", "manualDiscount",
  "taxRate", "taxAmount", payments, total, mode, status, "createdAt",
  "placeOfSupply", "buyerGstin", "docTypeOverride"
`;

/** The catalog's GST fields for the products on an order. */
async function loadProductTax(db, tenantId, items) {
  const ids = [...new Set(items.map((item) => String(item.productId || "")).filter(Boolean))];

  if (!ids.length) return new Map();

  const { rows } = await db.query(
    `
      SELECT id, "gstRate", "hsnSac", "taxInclusive"
      FROM products
      WHERE "tenantId" = $1 AND id = ANY($2::text[])
    `,
    [tenantId, ids],
  );

  return new Map(rows.map((row) => [row.id, row]));
}

/**
 * Create an invoice snapshot for a completed order.
 *
 * Idempotent: returns the existing invoice when one already exists for
 * the order. Safe to call on every completion transition and from the
 * read-only backfill paths in the customer APIs.
 *
 * What is issued depends on the business: a plain Receipt unless it is
 * GST-registered (and its plan includes GST invoicing), in which case a Tax
 * Invoice or Bill of Supply with the GST split. A receipt for money
 * actually taken is never optional: every completed order gets a document.
 *
 * Returns { ok, invoice } or { ok: false, reason: 'missing' }.
 */
export async function createInvoiceForOrder(tenantId, orderId, { fresh = false } = {}) {
  await ensureSchema();

  const db = getDb();

  const { rows: existing } = await db.query(
    `
      SELECT * FROM invoices
      WHERE "orderId" = $1 AND "docType" <> 'credit_note'
      ORDER BY (status = 'issued') DESC, "issuedAt" DESC
      LIMIT 1
    `,
    [orderId],
  );

  if (existing[0]) {
    if (existing[0].status !== "cancelled") {
      return { ok: true, invoice: existing[0], existing: true };
    }

    /*
     * Order re-completed after cancellation. A Tax Invoice was cancelled with
     * a credit note, so a fresh one is issued below. Anything else simply
     * comes back to life: numbers are never reused.
     */
    if (!fresh && existing[0].docType !== "tax_invoice") {
      const { rows: revived } = await db.query(
        `
          UPDATE invoices
          SET status = 'issued', "cancelledAt" = NULL, "cancelReason" = NULL
          WHERE id = $1
          RETURNING *
        `,
        [existing[0].id],
      );

      return { ok: true, invoice: revived[0] || existing[0], existing: true };
    }
  }

  const { rows: orderRows } = await db.query(
    `SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1 AND "tenantId" = $2 LIMIT 1`,
    [orderId, tenantId],
  );

  const order = orderRows[0];

  if (!order) {
    return { ok: false, reason: "missing" };
  }

  const items = normalizeOrderItems(order.items);

  const [{ rows: tenantRows }, products, gstAllowed, { rows: customerRows }] =
    await Promise.all([
      db.query(
        `SELECT name, address, phone, "taxSettings" FROM tenants WHERE id = $1 LIMIT 1`,
        [tenantId],
      ),
      loadProductTax(db, tenantId, items),
      tenantHasInvoices(tenantId),
      order.customerId
        ? db.query(
            `SELECT gstin, "legalName", "stateCode" FROM customers WHERE id = $1 AND "tenantId" = $2 LIMIT 1`,
            [order.customerId, tenantId],
          )
        : Promise.resolve({ rows: [] }),
    ]);

  const settings = normalizeTaxSettings(tenantRows[0]?.taxSettings);
  const buyerRecord = customerRows[0] || {};

  const tax = buildInvoiceTax({
    order: { ...order, items },
    settings,
    gstAllowed,
    products,
    customer: buyerRecord,
  });

  const customer = order.customer && typeof order.customer === "object" ? order.customer : {};
  const buyer = {
    name: buyerRecord.legalName || customer.name || "",
    phone: customer.phone || "",
    gstin: tax.buyerGstin || "",
    stateCode: tax.placeOfSupply || "",
  };

  const seller = tax.docType === "receipt" ? null : sellerSnapshot(tenantRows[0], settings);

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

  const now = new Date();

  try {
    const invoice = await withTransaction(db, async (client) => {
      const { number, fiscalYear } = await allocateInvoiceNumber(client, {
        tenantId,
        docType: tax.docType,
        prefix: settings.invoicePrefix,
        date: now,
      });

      const { rows } = await client.query(
        `
          INSERT INTO invoices (
            id, "tenantId", "orderId", "customerId", number, status,
            customer, items, subtotal, "deliveryFee", discount,
            "membershipDiscount", "membershipApplied", "manualDiscount",
            "taxRate", "taxAmount", payments, total, mode, "issuedAt", "createdAt",
            "docType", seller, buyer, "placeOfSupply", "taxBreakup",
            "taxableValue", cgst, sgst, igst, "roundOff", "fiscalYear", "dueDate"
          )
          VALUES (
            $1, $2, $3, $4, $5, 'issued', $6, $7, $8, $9, $10, $11, $12, $13,
            $14, $15, $16, $17, $18, $19, $19,
            $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31
          )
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
           * the booking route stored canonical lines does not print
           * "undefined × ..." and a ₹0 line total. The GST fields of each
           * line ride along for the printed HSN / rate columns.
           */
          jsonSafe(withLineTax(items, tax.lines)),
          Number(order.subtotal || 0),
          Number(order.deliveryFee || 0),
          finalDiscount,
          Number(order.membershipDiscount || 0),
          order.membershipApplied === undefined ? null : order.membershipApplied,
          Number(order.manualDiscount || 0),
          tax.taxRate,
          tax.taxAmount,
          jsonSafe(Array.isArray(order.payments) ? order.payments : []),
          Number(order.total || 0),
          order.mode || null,
          now.toISOString(),
          tax.docType,
          jsonSafe(seller),
          jsonSafe(buyer),
          tax.placeOfSupply,
          jsonSafe(tax.taxBreakup),
          tax.taxableValue,
          tax.cgst,
          tax.sgst,
          tax.igst,
          tax.roundOff,
          fiscalYear,
          tax.docType === "credit_note" ? null : dueDateFor(settings, now.toISOString()),
        ],
      );

      return rows[0];
    });

    return { ok: true, invoice };
  } catch (error) {
    /*
     * Unique violation on orderId - a concurrent completion created it.
     */
    if (error?.code === "23505") {
      const { rows: race } = await db.query(
        `
          SELECT * FROM invoices
          WHERE "orderId" = $1 AND "docType" <> 'credit_note' AND status = 'issued'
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

/* =========================================================
   CANCEL
========================================================= */

/**
 * Mark an order's invoice cancelled (order was cancelled after
 * completion). Keeps the record for audit; numbers are never reused.
 * A Tax Invoice is cancelled with a linked Credit Note, as GST requires.
 */
export async function cancelInvoiceForOrder(tenantId, orderId, reason = "Order cancelled") {
  await ensureSchema();

  const db = getDb();

  return withTransaction(db, async (client) => {
    const { rows } = await client.query(
      `
        UPDATE invoices
        SET status = 'cancelled', "cancelledAt" = $1, "cancelReason" = $4
        WHERE "orderId" = $2
          AND "tenantId" = $3
          AND "docType" <> 'credit_note'
          AND status = 'issued'
        RETURNING *
      `,
      [new Date().toISOString(), orderId, tenantId, String(reason || "").slice(0, 200)],
    );

    const original = rows[0];

    if (!original) return null;

    if (original.docType === "tax_invoice") {
      await issueCreditNote(client, original, reason);
    }

    return { id: original.id, number: original.number };
  });
}

async function issueCreditNote(client, original, reason) {
  const { rows: tenantRows } = await client.query(
    `SELECT "taxSettings" FROM tenants WHERE id = $1`,
    [original.tenantId],
  );

  const settings = normalizeTaxSettings(tenantRows[0]?.taxSettings);
  const now = new Date();

  const { number, fiscalYear } = await allocateInvoiceNumber(client, {
    tenantId: original.tenantId,
    docType: "credit_note",
    prefix: settings.invoicePrefix,
    date: now,
  });

  await client.query(
    `
      INSERT INTO invoices (
        id, "tenantId", "orderId", "customerId", number, status, customer, items,
        subtotal, "deliveryFee", discount, "membershipDiscount", "manualDiscount",
        "taxRate", "taxAmount", payments, total, mode, "issuedAt", "createdAt",
        "docType", seller, buyer, "placeOfSupply", "taxBreakup", "taxableValue",
        cgst, sgst, igst, "roundOff", "refInvoiceId", reason, "fiscalYear"
      )
      SELECT
        $1, "tenantId", "orderId", "customerId", $2, 'issued', customer, items,
        subtotal, "deliveryFee", discount, "membershipDiscount", "manualDiscount",
        "taxRate", "taxAmount", '[]'::jsonb, total, mode, $3, $3,
        'credit_note', seller, buyer, "placeOfSupply", "taxBreakup", "taxableValue",
        cgst, sgst, igst, "roundOff", id, $4, $5
      FROM invoices WHERE id = $6
    `,
    [uuid(), number, now.toISOString(), String(reason || "").slice(0, 200), fiscalYear, original.id],
  );
}

/* =========================================================
   HELPERS
========================================================= */

/**
 * Order lines with the GST fields the invoice computed for each. The tax
 * lines cover only the billable lines (see billableItems), in order.
 */
function withLineTax(items, taxLines) {
  const billable = new Set(billableItems(items));
  const queue = taxLines.filter((line) => !line.delivery);
  let next = 0;

  return items.map((item) => {
    if (!billable.has(item)) return item;

    const line = queue[next++];

    return line
      ? { ...item, gstRate: line.rate, hsnSac: line.hsnSac || "", taxableValue: line.taxable, taxAmount: line.tax }
      : item;
  });
}

function jsonSafe(value) {
  if (value === undefined || value === null) return null;

  return typeof value === "object" ? JSON.stringify(value) : value;
}
