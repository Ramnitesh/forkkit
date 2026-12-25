import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { invoicePdfResponse } from "@/lib/printing/invoice-pdf-response";

/**
 * GET /api/tenant/:slug/invoice/:id/pdf
 *
 * The same A4 PDF for anybody holding the shared invoice link. The id can be
 * the invoice id or its per-tenant number, as on the page itself.
 */
export async function GET(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();
    const { slug, id } = await params;

    const { rows } = await db.query(
      `
        SELECT i.*, ref.number AS "refInvoiceNumber"
        FROM invoices i
        JOIN tenants t ON t.id = i."tenantId"
        LEFT JOIN invoices ref
          ON ref.id = i."refInvoiceId" AND ref."tenantId" = i."tenantId"
        WHERE (i.id = $1 OR i.number = $1) AND t.slug = $2
        LIMIT 1
      `,
      [id, slug],
    );

    const invoice = rows[0];

    if (!invoice) return err("Invoice not found", 404);

    const suspended = await tenantSuspendedGuard(invoice.tenantId);

    if (suspended) return suspended;

    const { rows: tenantRows } = await db.query(
      `SELECT name, template, address, phone, email, "taxSettings", "paymentSettings" FROM tenants WHERE id = $1 LIMIT 1`,
      [invoice.tenantId],
    );

    return await invoicePdfResponse(invoice, tenantRows[0]);
  } catch (e) {
    console.error("Public invoice PDF error:", e);
    return err("Failed to create the PDF", 500);
  }
}
