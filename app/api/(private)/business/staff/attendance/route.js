import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const ATTENDANCE_STATUSES = ["present", "absent", "leave", "half_day"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/business/staff/attendance?from=&to=&userId=
 *
 * Attendance history for :from → :to (YYYY-MM-DD), optionally filtered
 * to one member. Managers/owners use this for the Attendance tab.
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "teams", null, "read", [
    "owner",
    "manager",
    "super_admin",
  ]);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const url = new URL(request.url);

    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const userId = url.searchParams.get("userId") || "";

    if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
      return err("from and to (YYYY-MM-DD) are required", 400);
    }

    const conditions = ['a."tenantId" = $1', "a.date >= $2", "a.date <= $3"];

    const values = [user.tenantId, from, to];

    let index = 4;

    if (userId) {
      conditions.push(`a."userId" = $${index++}`);
      values.push(userId);
    }

    const { rows } = await db.query(
      `
        SELECT
          a.id, a."userId", u.name, u.role, a.date, a.status,
          a."checkIn", a."checkOut", a.note
        FROM staff_attendance a
        JOIN users u ON u.id = a."userId"
        WHERE ${conditions.join(" AND ")}
        ORDER BY a.date DESC, u.name ASC
        LIMIT 500
      `,
      values,
    );

    return json({ records: rows });
  } catch (e) {
    console.error("Attendance history error:", e);
    return err("Failed to load attendance history", 500);
  }
}

/**
 * POST /api/business/staff/attendance
 *
 * Manager/owner override - mark or correct one staff member's
 * attendance on one date (upsert).
 *
 * Body: { userId, date (YYYY-MM-DD), status?, checkIn?, checkOut?, note? }
 *
 * Gated to owner/manager/super_admin: staff record their own
 * attendance via POST /api/business/team/attendance/me.
 */
export async function POST(request) {
  const { user, error } = await requireModule(request, "teams", null, "read", [
    "owner",
    "manager",
    "super_admin",
  ]);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.attendance, body);
    if (invalid) return invalid;

    const userId = String(body.userId || "");

    const date = String(body.date || "").slice(0, 10);

    const status = String(body.status || "").trim().toLowerCase();

    if (!userId || !DATE_RE.test(date)) {
      return err("userId and date (YYYY-MM-DD) are required", 400);
    }

    if (status && !ATTENDANCE_STATUSES.includes(status)) {
      return err("Invalid attendance status", 400);
    }

    const { rows: member } = await db.query(
      `
        SELECT id FROM users
        WHERE id = $1 AND "tenantId" = $2 AND role IN ('staff', 'manager')
        LIMIT 1
      `,
      [userId, user.tenantId],
    );

    if (!member.length) {
      return err("Staff member not found", 404);
    }

    const checkIn = String(body.checkIn || "").trim() || null;
    const checkOut = String(body.checkOut || "").trim() || null;

    /*
     * A check-in with no explicit status counts as present; an empty
     * status otherwise clears back to the default.
     */
    const finalStatus = status || (checkIn ? "present" : "present");

    await db.query(
      `
        INSERT INTO staff_attendance (
          id, "tenantId", "userId", date, status, "checkIn", "checkOut", note, "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT ("userId", date)
        DO UPDATE SET
          status = EXCLUDED.status,
          "checkIn" = EXCLUDED."checkIn",
          "checkOut" = EXCLUDED."checkOut",
          note = EXCLUDED.note
      `,
      [
        uuid(),
        user.tenantId,
        userId,
        date,
        finalStatus,
        checkIn,
        checkOut,
        String(body.note || "").trim() || null,
        new Date().toISOString(),
      ],
    );

    return json({ success: true });
  } catch (e) {
    console.error("Attendance error:", e);
    return err("Failed to mark attendance", 500);
  }
}