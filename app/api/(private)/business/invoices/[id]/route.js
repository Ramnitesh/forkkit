import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tenantHasInvoices, buildInvoiceShareUrl } from "@/lib/orders/invoices";
import { normalizeOrderItems } from "@/lib/orders/order-items";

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

    if (!hasInvoices) {
      return err("Upgrade your plan to use invoices", 403);
    }

    const { id } = await params;

    const { rows } = await db.query(
      `
        SELECT *
        FROM invoices
        WHERE id = $1 AND "tenantId" = $2
        LIMIT 1
      `,
      [id, user.tenantId],
    );

    const invoice = rows[0];

    if (!invoice) {
      return err("Invoice not found", 404);
    }

    const { rows: tenantRows } = await db.query(
      `
        SELECT slug, name, address, phone, email, logo, "primaryColor"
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
