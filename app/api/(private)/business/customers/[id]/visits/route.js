import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getStaffRecordScope } from "@/lib/auth/staff-access";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { VISIT_FILTER_SQL } from "@/lib/business/customer-visits";

/**
 * GET /api/business/customers/:id/visits
 *
 * The customer's visit history: their past bills here, newest first. Staff
 * see only the records assigned to them, like the customer's order list.
 */
export async function GET(request, { params }) {
  const { user, error } = await requireAuth(request);
  if (error) return error;

  const { id } = await params;
  if (!id) return err("Customer id is required", 400);

  try {
    const db = getDb();
    const staffScopeId = await getStaffRecordScope(user);

    const { rows } = await db.query(
      `
        SELECT o.id, o.token, o.mode, o.status, o.total, o."paymentStatus",
               o."paymentType", o.items, o."createdAt"
        FROM orders o
        WHERE o."customerId" = $1
          AND o."tenantId" = $2
          AND ${VISIT_FILTER_SQL("o")}
          AND ($3::text IS NULL OR o."assignedStaffId" = $3)
        ORDER BY o."createdAt" DESC
        LIMIT 200
      `,
      [id, user.tenantId, staffScopeId],
    );

    return json({
      visits: rows.map((order) => ({
        ...order,
        items: normalizeOrderItems(order.items).map((item) => ({
          name: item.name,
          qty: item.qty,
        })),
      })),
    });
  } catch (caught) {
    console.error("Customer visits error:", caught);
    return err("Failed to load visits", 500);
  }
}
