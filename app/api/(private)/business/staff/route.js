import { ensureSchema, getDb } from "@/lib/core/mongodb";
import { indiaDate } from "@/lib/core/india-time.mjs";

import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";

/**
 * GET /api/business/staff
 *
 * Staff management payload: active staff list, their weekly shifts,
 * attendance for ?date= (default today) and performance aggregates
 * (completed order count + revenue) for ?days= window (default 30).
 *
 * The "orders" permission here is deliberate, not a copy-paste slip: it is
 * the widest grant a `staff` role can hold (see DEFAULT_STAFF_PERMISSIONS),
 * and gating on the owner-only "staff" key would lock staff members out of
 * their own attendance. What this route actually needed was the feature
 * gate, which is why it now goes through requireModule.
 */
export async function GET(request) {
  const { user, error } = await requireModule(
    request,
    "teams",
    "orders",
    "read",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const url = new URL(request.url);

    const today = indiaDate();

    const date = String(url.searchParams.get("date") || today).slice(0, 10);

    const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 365);

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const dayOfWeek = new Date(`${date}T00:00:00`).getDay();

    const [staff, shifts, attendance, performance] = await Promise.all([
      db.query(
        `
          SELECT id, name, phone, email, role, "isActive", "outletId", responsibility
          FROM users
          WHERE "tenantId" = $1
            AND role IN ('staff', 'manager')
          ORDER BY name ASC
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT id, "userId", "dayOfWeek", "startTime", "endTime", note
          FROM staff_shifts
          WHERE "tenantId" = $1
          ORDER BY "dayOfWeek", "startTime"
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT id, "userId", date, status, "checkIn", "checkOut", note
          FROM staff_attendance
          WHERE "tenantId" = $1 AND date = $2
        `,
        [user.tenantId, date],
      ),
      db.query(
        `
          SELECT "assignedStaffId" AS "userId",
                 COUNT(*)::int AS orders,
                 COALESCE(SUM(total), 0) AS revenue
          FROM orders
          WHERE "tenantId" = $1
            AND status = 'completed'
            AND "assignedStaffId" IS NOT NULL
            AND "createdAt" >= $2
          GROUP BY "assignedStaffId"
        `,
        [user.tenantId, since],
      ),
    ]);

    const performanceMap = Object.fromEntries(
      performance.rows.map((row) => [
        row.userId,
        { orders: Number(row.orders), revenue: Number(row.revenue) },
      ]),
    );

    return json({
      date,
      staff: staff.rows,
      shifts: shifts.rows,
      attendance: attendance.rows,
      performance: performanceMap,
    });
  } catch (e) {
    console.error("Staff list error:", e);
    return err("Failed to load staff data", 500);
  }
}
