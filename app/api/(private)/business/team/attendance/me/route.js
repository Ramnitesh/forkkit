import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { indiaDate, indiaTime } from "@/lib/core/india-time.mjs";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { STAFF_LOGIN_ROLES } from "@/lib/auth/permissions";
import { BIOMETRIC_ATTENDANCE_KEY } from "@/lib/business/modules";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { resolveTeamSettings } from "@/lib/business/team-settings";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * Self-service attendance for any logged-in team member
 * (owner / manager / staff / super_admin).
 *
 *   GET  /api/business/team/attendance/me
 *        → today's record, today's weekly shifts, recent history.
 *
 *   POST /api/business/team/attendance/me
 *        Body { action: "checkIn" | "checkOut", time?: "HH:MM" }
 *        → upserts the caller's own record for today (defaults time to
 *          the current time). Dates and times are India time.
 *
 * Feature-gated on `teams` like the rest of the area. Every logged-in
 * role is still accepted, because a `staff` member with no teams
 * entitlement has nothing to clock into.
 */

export async function GET(request) {
  const { user, error } = await requireModule(
    request,
    "teams",
    null,
    "read",
    STAFF_LOGIN_ROLES,
  );

  if (error) return error;

  try {
    const db = getDb();

    const date = indiaDate();

    const dayOfWeek = new Date(`${date}T00:00:00`).getDay();

    const [userRow, attendance, shifts, history, tenantRow] = await Promise.all([
      db.query(
        `
          SELECT id, name, role, "outletId", responsibility
          FROM users
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [user.userId, user.tenantId],
      ),
      db.query(
        `
          SELECT id, date, status, "checkIn", "checkOut", note
          FROM staff_attendance
          WHERE "tenantId" = $1 AND "userId" = $2 AND date = $3
          LIMIT 1
        `,
        [user.tenantId, user.userId, date],
      ),
      db.query(
        `
          SELECT "dayOfWeek", "startTime", "endTime"
          FROM staff_shifts
          WHERE "tenantId" = $1 AND "userId" = $2
          ORDER BY "dayOfWeek", "startTime"
        `,
        [user.tenantId, user.userId],
      ),
      db.query(
        `
          SELECT date, status, "checkIn", "checkOut"
          FROM staff_attendance
          WHERE "tenantId" = $1 AND "userId" = $2
          ORDER BY date DESC
          LIMIT 60
        `,
        [user.tenantId, user.userId],
      ),
      db.query(`SELECT "teamSettings" FROM tenants WHERE id = $1 LIMIT 1`, [
        user.tenantId,
      ]),
    ]);

    return json({
      requireBiometric:
        resolveTeamSettings(tenantRow.rows[0]).requireBiometric &&
        (await getTenantEnabledModules(user.tenantId)).includes(
          BIOMETRIC_ATTENDANCE_KEY,
        ),
      member: userRow.rows[0] || null,
      today: attendance.rows[0] || null,
      shiftsToday: (shifts.rows || []).filter(
        (s) => s.dayOfWeek === dayOfWeek,
      ),
      history: history.rows.length ? history.rows : [attendance.rows[0]].filter(Boolean),
    });
  } catch (e) {
    console.error("My attendance error:", e);
    return err("Failed to load attendance", 500);
  }
}

export async function POST(request) {
  const { user, error } = await requireModule(
    request,
    "teams",
    null,
    "read",
    STAFF_LOGIN_ROLES,
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.ownAttendance, body);
    if (invalid) return invalid;

    const { rows: tenantRows } = await db.query(
      `SELECT "teamSettings" FROM tenants WHERE id = $1 LIMIT 1`,
      [user.tenantId],
    );

    const enabled = await getTenantEnabledModules(user.tenantId);

    if (
      enabled.includes(BIOMETRIC_ATTENDANCE_KEY) &&
      resolveTeamSettings(tenantRows[0]).requireBiometric
    ) {
      return err("Attendance is marked on the fingerprint device", 403);
    }

    const action = String(body.action || "").trim().toLowerCase();

    if (!["checkin", "checkout"].includes(action)) {
      return err("action must be checkIn or checkOut", 400);
    }

    let time = String(body.time || "").trim();

    if (!/^\d{2}:\d{2}$/.test(time)) time = indiaTime();

    const date = indiaDate();

    const { rows: existing } = await db.query(
      `
        SELECT "checkIn", "checkOut"
        FROM staff_attendance
        WHERE "tenantId" = $1 AND "userId" = $2 AND date = $3
        LIMIT 1
      `,
      [user.tenantId, user.userId, date],
    );

    const record = existing[0] || { checkIn: null, checkOut: null };

    let note = null;

    if (action === "checkin" && record.checkIn) {
      /* Idempotent re-check-in - don't overwrite the first punch. */
      return json({
        success: true,
        already: true,
        date,
        checkIn: record.checkIn,
        checkOut: record.checkOut,
      });
    }

    if (action === "checkout") {
      if (!record.checkIn) {
        return err("Check in before checking out", 400);
      }

      if (record.checkOut) {
        return json({
          success: true,
          already: true,
          date,
          checkIn: record.checkIn,
          checkOut: record.checkOut,
        });
      }

      note = "checked out via self-service";
    }

    const checkIn = action === "checkin" ? time : record.checkIn;
    const checkOut = action === "checkout" ? time : record.checkOut;

    await db.query(
      `
        INSERT INTO staff_attendance (
          id, "tenantId", "userId", date, status, "checkIn", "checkOut", note, "createdAt"
        )
        VALUES ($1, $2, $3, $4, 'present', $5, $6, $7, $8)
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
        user.userId,
        date,
        checkIn,
        checkOut,
        note,
        new Date().toISOString(),
      ],
    );

    return json({ success: true, date, checkIn, checkOut });
  } catch (e) {
    console.error("Attendance check-in error:", e);
    return err("Failed to update attendance", 500);
  }
}