import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";

/**
 * GET /api/customer/orders
 *
 * Order history for the logged-in storefront customer. Guest orders placed
 * with the same phone (before login existed) are included via the customer
 * jsonb phone match so history feels complete.
 *
 * Supports ?limit= (default 20) and ?status= filter.
 */
export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const url = new URL(request.url);

    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 20, 1), 100);

    const status = url.searchParams.get("status");

    const params = [customer.tenantId, customer.customerId, customer.phone];

    let statusClause = "";

    if (status) {
      params.push(String(status));
      statusClause = ` AND status = $${params.length}`;
    }

    const { rows } = await db.query(
      `
        SELECT
          id,
          mode,
          status,
          items,
          customer,
          subtotal,
          "deliveryFee",
          "membershipDiscount",
          "membershipApplied",
          "membershipItems",
          "walletApplied",
          "discount",
          total,
          "paymentType",
          "paymentStatus",
          "scheduledAt",
          "createdAt"
        FROM orders
        WHERE "tenantId" = $1
          AND ("customerId" = $2 OR ("customerId" IS NULL AND customer->>'phone' = $3))
          ${statusClause}
        ORDER BY "createdAt" DESC
        LIMIT ${limit}
      `,
      params,
    );

    return json({
      orders: rows.map((row) => ({
        ...row,
        subtotal: Number(row.subtotal || 0),
        deliveryFee: Number(row.deliveryFee || 0),
        total: Number(row.total || 0),
      })),
    });
  } catch (e) {
    console.error("Customer order history error:", e);
    return err("Failed to load order history", 500);
  }
}
