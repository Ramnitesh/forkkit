import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { tenantHasInvoices } from "@/lib/invoices";

/**
 * GET /api/business/invoices
 *
 * Invoice list for the dashboard. Supports ?q= (number or customer
 * phone), ?status=, ?limit= (default 50, max 200).
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "invoices", "invoices", "read");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const hasInvoices = await tenantHasInvoices(user.tenantId);

    if (!hasInvoices) {
      return json({ hasInvoices: false, invoices: [] });
    }

    const url = new URL(request.url);

    const limit = Math.min(
      Math.max(Number(url.searchParams.get("limit")) || 50, 1),
      200,
    );

    const q = String(url.searchParams.get("q") || "").trim();

    const status = String(url.searchParams.get("status") || "").trim();

    const params = [user.tenantId];

    let where = `"tenantId" = $1`;

    if (q) {
      params.push(`%${q}%`);
      where += ` AND (number ILIKE $${params.length} OR customer->>'phone' LIKE $${params.length})`;
    }

    if (status) {
      params.push(status);
      where += ` AND status = $${params.length}`;
    }

    const { rows } = await db.query(
      `
        SELECT
          id,
          "orderId",
          number,
          status,
          customer,
          subtotal,
          "deliveryFee",
          discount,
          total,
          mode,
          "issuedAt",
          "cancelledAt"
        FROM invoices
        WHERE ${where}
        ORDER BY "issuedAt" DESC
        LIMIT ${limit}
      `,
      params,
    );

    const { rows: totals } = await db.query(
      `
        SELECT
          COUNT(*)::int AS count,
          COALESCE(SUM(total), 0) AS amount
        FROM invoices
        WHERE "tenantId" = $1 AND status = 'issued'
      `,
      [user.tenantId],
    );

    return json({
      hasInvoices: true,
      invoices: rows,
      summary: {
        count: Number(totals[0]?.count || 0),
        amount: Number(totals[0]?.amount || 0),
      },
    });
  } catch (e) {
    console.error("Invoices list error:", e);
    return err("Failed to load invoices", 500);
  }
}
