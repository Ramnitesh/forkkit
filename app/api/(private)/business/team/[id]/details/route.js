import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { indiaDate } from "@/lib/core/india-time.mjs";
import {
  collectedOn,
  summariseAttendance,
  summariseWork,
  teamWorkLabels,
} from "@/lib/business/team-member-details";

const TEAM_OWNER_ROLES = ["owner", "super_admin"];

/**
 * GET /api/business/team/:id/details?days=30
 *
 * Everything the team page shows for one member: profile, the orders /
 * bookings / services assigned to them in the window with what was paid on
 * each, totals and commission, shifts, and attendance. Words and what to
 * count follow the business type.
 */
export async function GET(request, { params }) {
  const { user, error } = await requireModule(request, "teams", null, "read", TEAM_OWNER_ROLES);
  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();
    const { id } = await params;
    const days = Math.min(Math.max(Number(new URL(request.url).searchParams.get("days")) || 30, 1), 365);
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

    const { rows: members } = await db.query(
      `SELECT id, name, email, phone, role, permissions, "isActive", "outletId",
              responsibility, "commissionRate", "createdAt"
       FROM users WHERE id = $1 AND "tenantId" = $2 LIMIT 1`,
      [id, user.tenantId],
    );
    if (!members[0]) return err("Member not found", 404);

    const member = members[0];
    const [tenant, outlets, orders, shifts, attendance] = await Promise.all([
      db.query(`SELECT template FROM tenants WHERE id = $1`, [user.tenantId]),
      db.query(`SELECT name FROM outlets WHERE id = $1 AND "tenantId" = $2`, [member.outletId || "", user.tenantId]),
      db.query(
        `SELECT id, mode, status, items, total, "paymentStatus", "paymentAmount", "paymentMethod",
                customer, "scheduledAt", "createdAt"
         FROM orders
         WHERE "tenantId" = $1 AND "assignedStaffId" = $2 AND "createdAt" >= $3
         ORDER BY "createdAt" DESC LIMIT 200`,
        [user.tenantId, id, since],
      ),
      db.query(
        `SELECT id, "dayOfWeek", "startTime", "endTime", note FROM staff_shifts
         WHERE "tenantId" = $1 AND "userId" = $2 ORDER BY "dayOfWeek", "startTime"`,
        [user.tenantId, id],
      ),
      db.query(
        `SELECT date, status, "checkIn", "checkOut" FROM staff_attendance
         WHERE "tenantId" = $1 AND "userId" = $2 AND date >= $3 ORDER BY date DESC`,
        [user.tenantId, id, since],
      ),
    ]);

    const template = tenant.rows[0]?.template || "";
    const outletName = outlets.rows[0]?.name || null;
    const records = orders.rows.map((o) => ({
      id: o.id,
      mode: o.mode,
      status: o.status,
      items: (Array.isArray(o.items) ? o.items : []).map((i) => ({
        name: i.name || i.title || "Item",
        qty: Number(i.qty ?? i.quantity ?? 1) || 1,
      })),
      total: Number(o.total) || 0,
      collected: collectedOn(o),
      paymentStatus: o.paymentStatus || "unpaid",
      paymentMethod: o.paymentMethod || null,
      customerName: o.customer?.name || null,
      scheduledAt: o.scheduledAt || null,
      createdAt: o.createdAt,
    }));

    return json({
      today: indiaDate(),
      days,
      labels: teamWorkLabels(template),
      template,
      outletName,
      member,
      work: summariseWork(orders.rows, member.commissionRate),
      records,
      shifts: shifts.rows,
      attendance: { summary: summariseAttendance(attendance.rows), rows: attendance.rows.slice(0, 31) },
    });
  } catch (e) {
    console.error("Team member details error:", e);
    return err("Failed to load member details", 500);
  }
}
