import { ensureSchema, getDb } from "../core/mongodb";
import { cancelInvoiceForOrder, createInvoiceForOrder, tenantHasInvoices } from "./invoices.js";
import { isValidGstin, normalizeGstin } from "./gst/gstin.js";
import { normalizeTaxSettings } from "./gst/tax-settings.js";

/** Cancel one issued document (a Tax Invoice also gets a Credit Note). */
export async function cancelInvoiceById(tenantId, invoiceId, reason) {
  await ensureSchema();

  const { rows } = await getDb().query(
    `SELECT "orderId", status, "docType" FROM invoices WHERE id = $1 AND "tenantId" = $2 LIMIT 1`,
    [invoiceId, tenantId],
  );
  const invoice = rows[0];

  if (!invoice) return { ok: false, status: 404, error: "Invoice not found" };
  if (invoice.docType === "credit_note") return { ok: false, status: 400, error: "A credit note cannot be cancelled" };
  if (invoice.status !== "issued") return { ok: false, status: 409, error: "This document is already cancelled" };

  const cancelled = await cancelInvoiceForOrder(tenantId, invoice.orderId, reason || "Cancelled by business");

  return cancelled ? { ok: true, cancelled } : { ok: false, status: 409, error: "Nothing to cancel" };
}

/**
 * Replace a Receipt or Bill of Supply with a Tax Invoice, e.g. when the
 * customer later asks for GST input credit. The old document is voided (its
 * number is never reused); the new one is numbered in the Tax Invoice series.
 */
export async function convertToTaxInvoice(tenantId, invoiceId, { buyerGstin = "" } = {}) {
  await ensureSchema();

  const db = getDb();
  const gstin = normalizeGstin(buyerGstin);

  if (gstin && !isValidGstin(gstin)) return { ok: false, status: 400, error: "The customer GSTIN is not valid" };

  const [{ rows: tenantRows }, allowed, { rows }] = await Promise.all([
    db.query(`SELECT "taxSettings" FROM tenants WHERE id = $1`, [tenantId]),
    tenantHasInvoices(tenantId),
    db.query(`SELECT "orderId", status, "docType" FROM invoices WHERE id = $1 AND "tenantId" = $2 LIMIT 1`, [invoiceId, tenantId]),
  ]);

  const settings = normalizeTaxSettings(tenantRows[0]?.taxSettings);
  const invoice = rows[0];

  if (!invoice) return { ok: false, status: 404, error: "Invoice not found" };
  if (!allowed || !settings.gstRegistered || settings.composition) {
    return { ok: false, status: 400, error: "Turn on GST registration in Settings, Tax first" };
  }
  if (invoice.status !== "issued" || invoice.docType === "tax_invoice" || invoice.docType === "credit_note") {
    return { ok: false, status: 409, error: "Only an issued receipt or bill of supply can be converted" };
  }

  await db.query(
    `UPDATE orders SET "docTypeOverride" = 'tax_invoice', "buyerGstin" = $1 WHERE id = $2 AND "tenantId" = $3`,
    [gstin || null, invoice.orderId, tenantId],
  );
  await db.query(
    `UPDATE invoices SET status = 'cancelled', "cancelledAt" = $1, "cancelReason" = 'Replaced by a tax invoice'
     WHERE id = $2 AND "tenantId" = $3`,
    [new Date().toISOString(), invoiceId, tenantId],
  );

  const result = await createInvoiceForOrder(tenantId, invoice.orderId, { fresh: true });

  return result.ok ? { ok: true, invoice: result.invoice } : { ok: false, status: 500, error: "Could not issue the tax invoice" };
}

/** Set, change or clear (null) the day an invoice falls due. */
export async function setInvoiceDueDate(tenantId, invoiceId, dueDate) {
  await ensureSchema();

  const day = dueDate === null || dueDate === "" ? null : String(dueDate).trim();

  if (day !== null && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, status: 400, error: "Choose a valid due date" };

  const { rows } = await getDb().query(
    `
      UPDATE invoices SET "dueDate" = $1
      WHERE id = $2 AND "tenantId" = $3 AND "docType" <> 'credit_note' AND status = 'issued'
      RETURNING id, "dueDate"
    `,
    [day, invoiceId, tenantId],
  );

  return rows[0] ? { ok: true, invoice: rows[0] } : { ok: false, status: 404, error: "Invoice not found" };
}
