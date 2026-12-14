import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { RETURN_STATUSES } from "@/lib/business/return-settings";
import { getStaffRecordScope } from "@/lib/auth/staff-access";

/*
 * Return requests, business side.
 *
 * Read-only list for the owner's Returns page. The customer snapshot and the
 * item snapshot are stored on the request itself, so the page renders the same
 * thing even if the order or the account is later edited or removed. Gated on
 * the same "orders" permission as the orders list - returns are part of
 * fulfilment, not a separate module.
 */

/** GET /api/business/returns[?status=requested] */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "orders", "read");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { searchParams } = new URL(request.url);

    const requested = String(searchParams.get("status") || "")
      .trim()
      .toLowerCase();

    const status = RETURN_STATUSES.includes(requested) ? requested : null;
    const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 10, 1), 100);
    const page = Math.max(Number(searchParams.get("page")) || 1, 1);
    const offset = (page - 1) * limit;

    /*
     * Returns are order records. A scoped staff user sees only returns for
     * orders assigned to them; a return whose order no longer joins is not
     * theirs to view either.
     */
    const staffScopeId = await getStaffRecordScope(user);

    const params = [user.tenantId];

    let statusClause = "";

    if (status) {
      params.push(status);
      statusClause = `AND r.status = $${params.length}`;
    }

    let staffClause = "";

    if (staffScopeId) {
      params.push(staffScopeId);
      staffClause = `AND o."assignedStaffId" = $${params.length}`;
    }

    const where = `r."tenantId" = $1 ${statusClause} ${staffClause}`;

    const { rows: countRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM return_requests r
        LEFT JOIN orders o
          ON o.id = r."orderId"
          AND o."tenantId" = r."tenantId"
        WHERE ${where}
      `,
      params,
    );

    const { rows } = await db.query(
      `
        SELECT
          r.id,
          r."orderId",
          r."tenantSlug",
          r."customerId",
          r.customer,
          r.items,
          r.reason,
          r.note,
          r.status,
          r."resolutionNote",
          r."createdAt",
          r."updatedAt",

          o.status AS "orderStatus",
          o.mode AS "orderMode",
          o.total AS "orderTotal"
        FROM return_requests r
        LEFT JOIN orders o
          ON o.id = r."orderId"
          AND o."tenantId" = r."tenantId"
        WHERE ${where}
        ORDER BY r."createdAt" DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, limit, offset],
    );

    const total = Number(countRows[0]?.count || 0);

    return json({
      returns: rows.map((row) => ({
        ...row,
        orderTotal: row.orderTotal == null ? null : Number(row.orderTotal),
        items: normalizeOrderItems(row.items),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (e) {
    console.error("Business returns load error:", e);

    return err("Failed to load return requests", 500);
  }
}
