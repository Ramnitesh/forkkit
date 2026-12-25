import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tenantHasInvoices, buildInvoiceShareUrl } from "@/lib/orders/invoices";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { cancelInvoiceById, convertToTaxInvoice, setInvoiceDueDate } from "@/lib/orders/invoice-actions";

/**
 * GET /api/business/invoices/:id
 *
 * Single invoice with tenant branding for the share/print views.
 */
export async function GET(request, { params }) {
  const { user, error } = await requirePermission(request, "invoices", "read");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const hasInvoices = await tenantHasInvoices(user.tenantId);

    const { id } = await params;

    const { rows } = await db.query(
      `
        SELECT i.*, ref.number AS "refInvoiceNumber"
        FROM invoices i
        LEFT JOIN invoices ref
          ON ref.id = i."refInvoiceId" AND ref."tenantId" = i."tenantId"
        WHERE i.id = $1 AND i."tenantId" = $2
        LIMIT 1
      `,
      [id, user.tenantId],
    );

    const invoice = rows[0];

    if (!invoice) {
      return err("Invoice not found", 404);
    }

    /* Receipts are free; the GST documents need the Invoices feature. */
    if (!hasInvoices && invoice.docType !== "receipt") {
      return err("Upgrade your plan to use invoices", 403);
    }

    const { rows: tenantRows } = await db.query(
      `
        SELECT slug, name, template, address, phone, email, logo, "primaryColor"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    return json({
      /*
       * Items normalized on the way out - the invoice snapshot can hold a
       * pre-canonical booking line ({ name, price }, no qty/unitPrice),
       * and the share/print view renders straight from this payload. See
       * lib/orders/order-items.js.
       */
      invoice: { ...invoice, items: normalizeOrderItems(invoice.items) },
      tenant: tenantRows[0] || null,
      shareUrl: buildInvoiceShareUrl(
        tenantRows[0]?.slug,
        invoice.id,
        invoice.number,
      ),
    });
  } catch (e) {
    console.error("Invoice detail error:", e);
    return err("Failed to load invoice", 500);
  }
}

/**
 * POST /api/business/invoices/:id
 *
 * { action: "cancel", reason }        void a document (a Tax Invoice also gets a Credit Note)
 * { action: "convert", buyerGstin }   replace a receipt or bill of supply with a Tax Invoice
 * { action: "dueDate", dueDate }       set the due date (YYYY-MM-DD), or null to clear it
 */
export async function POST(request, { params }) {
  const { user, error } = await requirePermission(request, "invoices", "edit");

  if (error) return error;

  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }

  try {
    if (!(await tenantHasInvoices(user.tenantId))) {
      return err("Upgrade your plan to use invoices", 403);
    }

    const { id } = await params;
    const reason = String(body?.reason || "").trim().slice(0, 200);

    let result;

    if (body?.action === "cancel") {
      result = await cancelInvoiceById(user.tenantId, id, reason);
    } else if (body?.action === "convert") {
      result = await convertToTaxInvoice(user.tenantId, id, { buyerGstin: body.buyerGstin });
    } else if (body?.action === "dueDate") {
      result = await setInvoiceDueDate(user.tenantId, id, body.dueDate);
    } else {
      return err("Unknown action", 400);
    }

    return result.ok ? json(result) : err(result.error, result.status);
  } catch (e) {
    console.error("Invoice action error:", e);
    return err("Could not update the invoice", 500);
  }
}
