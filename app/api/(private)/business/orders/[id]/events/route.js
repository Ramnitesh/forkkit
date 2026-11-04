import { getDb, ensureSchema } from "@/lib/mongodb";

import { json } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getOrderEvents } from "@/lib/order-events";
import {
  getStaffRecordScope,
  staffScopeAllowsRecord,
} from "@/lib/staff-access";

/**
 * GET /api/business/orders/:id/events
 *
 * Full activity timeline for one order/booking: creation, status
 * changes, payments, reschedules, staff assignment and item/customer
 * edits - newest first.
 */
export async function GET(request, { params }) {
  const { user, error } = await requirePermission(request, "orders", "read");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id: orderId } = await params;

    if (!orderId) {
      return json({ events: [] });
    }

    /*
     * Scope the order to this tenant, and - for a scoped staff user - to
     * the records assigned to them. Returning an empty timeline rather
     * than a different status keeps the drawer's existing empty state and
     * avoids confirming that someone else's record exists.
     */
    const staffScopeId = await getStaffRecordScope(user);

    const { rows } = await db.query(
      `
        SELECT id, "assignedStaffId" FROM orders
        WHERE id = $1 AND "tenantId" = $2
        LIMIT 1
      `,
      [orderId, user.tenantId],
    );

    if (!rows[0] || !staffScopeAllowsRecord(staffScopeId, rows[0])) {
      return json({ events: [] });
    }

    const events = await getOrderEvents({
      tenantId: user.tenantId,
      orderId,
    });

    return json({ events });
  } catch (e) {
    console.error("Order events error:", e);
    return json({ events: [] });
  }
}