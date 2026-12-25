import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tenantHasInvoices } from "@/lib/orders/invoices";
import { invoicePdfResponse } from "@/lib/printing/invoice-pdf-response";

/**
 * GET /api/business/invoices/:id/pdf
 *
 * The invoice as an A4 PDF download.
 */
export async function GET(request, { params }) {
  const { user, error } = await requirePermission(request, "invoices", "read");

  if (error) return error;

  try {
    await ensureSchema();

    const hasInvoices = await tenantHasInvoices(user.tenantId);

    const { id } = await params;
    const db = getDb();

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

    if (!rows[0]) return err("Invoice not found", 404);

    if (!hasInvoices && rows[0].docType !== "receipt") {
      return err("Upgrade your plan to use invoices", 403);
    }

    const { rows: tenantRows } = await db.query(
      `SELECT name, template, address, phone, email, "taxSettings", "paymentSettings" FROM tenants WHERE id = $1 LIMIT 1`,
      [user.tenantId],
    );

    return await invoicePdfResponse(rows[0], tenantRows[0]);
  } catch (e) {
    console.error("Invoice PDF error:", e);
    return err("Failed to create the PDF", 500);
  }
}
