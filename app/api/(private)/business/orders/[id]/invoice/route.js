import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { createInvoiceForOrder } from "@/lib/invoices";
import { buildInvoiceShareUrl } from "@/lib/invoice-share";

/**
 * POST /api/business/orders/:id/invoice
 *
 * Idempotent backfill for a completed order that has no invoice yet (older
 * records, or a completion where the invoice insert failed). The normal path
 * is the completion transition itself; this simply lets the POS and the order
 * list repair the document on demand without editing the settled order.
 */
export async function POST(request, { params }) {
  const { user, error } = await requirePermission(request, "orders", "edit");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    const { rows } = await db.query(
      `
        SELECT status
        FROM orders
        WHERE id = $1 AND "tenantId" = $2
        LIMIT 1
      `,
      [id, user.tenantId],
    );

    const order = rows[0];

    if (!order) return err("Order not found", 404);

    if (String(order.status).toLowerCase() !== "completed") {
      return err("Invoice is available only for completed orders", 409);
    }

    const result = await createInvoiceForOrder(user.tenantId, id);

    if (!result?.ok || !result?.invoice) {
      return err("Could not create invoice", 500);
    }

    const { rows: tenantRows } = await db.query(
      `
        SELECT slug
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    return json({
      invoice: {
        id: result.invoice.id,
        number: result.invoice.number,
        status: result.invoice.status,
      },
      tenant: tenantRows[0] || null,
      shareUrl: buildInvoiceShareUrl(
        tenantRows[0]?.slug,
        result.invoice.id,
        result.invoice.number,
      ),
    });
  } catch (e) {
    console.error("On-demand invoice creation failed:", e);

    return err("Could not create invoice", 500);
  }
}
