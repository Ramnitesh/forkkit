import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { verifyToken } from "@/lib/auth";
import { normalizeOrderItems } from "@/lib/order-items";

/**
 * GET /api/tenant/:slug/invoice/:id
 *
 * Public invoice payload for the customer-facing invoice page. Access is
 * granted by either:
 *
 *   - ?key= — the first 8 chars of the invoice id (unguessable link
 *     shared by the business over WhatsApp/email), or
 *   - a customer Bearer token owning the invoice.
 */
export async function GET(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();

    const { slug, id } = await params;

    const url = new URL(request.url);

    const key = String(url.searchParams.get("key") || "");

    const { rows } = await db.query(
      `
        SELECT i.*, t.slug AS "tenantSlug"
        FROM invoices i
        JOIN tenants t ON t.id = i."tenantId"
        WHERE i.id = $1 AND t.slug = $2
        LIMIT 1
      `,
      [id, slug],
    );

    const invoice = rows[0];

    if (!invoice) {
      return err("Invoice not found", 404);
    }

    const suspended = await tenantSuspendedGuard(invoice.tenantId);

    if (suspended) return suspended;

    /*
     * Auth: link key OR owning customer.
     */
    let authorized = key && key === invoice.id.slice(0, 8);

    if (!authorized) {
      const authHeader = request.headers.get("authorization") || "";

      if (authHeader.startsWith("Bearer ")) {
        const payload = verifyToken(authHeader.slice(7));

        authorized =
          payload?.role === "customer" &&
          payload.customerId === invoice.customerId;
      }
    }

    if (!authorized) {
      return err("unauthorized", 401);
    }

    const { rows: tenantRows } = await db.query(
      `
        SELECT slug, name, address, phone, email, logo, "primaryColor"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [invoice.tenantId],
    );

    return json({
      invoice: {
        id: invoice.id,
        number: invoice.number,
        status: invoice.status,
        customer: invoice.customer,
        /*
         * Normalized: an invoice snapshots the order's items verbatim, so
         * one raised from a pre-canonical booking line would otherwise
         * print "undefined × Haircut & Styling — ₹0" here. Read-side
         * normalization keeps every already-issued invoice correct
         * without touching a row. See lib/order-items.js.
         */
        items: normalizeOrderItems(invoice.items),
        subtotal: invoice.subtotal,
        deliveryFee: invoice.deliveryFee,
        discount: invoice.discount,
        membershipDiscount: invoice.membershipDiscount,
        membershipApplied: invoice.membershipApplied,
        total: invoice.total,
        mode: invoice.mode,
        issuedAt: invoice.issuedAt,
        cancelledAt: invoice.cancelledAt,
      },
      tenant: tenantRows[0] || null,
    });
  } catch (e) {
    console.error("Public invoice error:", e);
    return err("Failed to load invoice", 500);
  }
}
