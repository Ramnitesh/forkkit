import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/*
 * The "orders" permission is kept as-is (see staff/route.js for why);
 * these routes are feature-gated on `teams`.
 */

/**
 * POST /api/business/staff/shifts
 *
 * Add a weekly shift for a staff member.
 *
 * Body: { userId, dayOfWeek (0-6), startTime "HH:MM", endTime "HH:MM", note? }
 */
export async function POST(request) {
  const { user, error } = await requireModule(
    request,
    "teams",
    "orders",
    "create",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.shift, body);
    if (invalid) return invalid;

    const userId = String(body.userId || "");

    const dayOfWeek = Math.trunc(Number(body.dayOfWeek));

    const startTime = String(body.startTime || "").trim();

    const endTime = String(body.endTime || "").trim();

    if (!userId || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
      return err("userId and dayOfWeek (0-6) are required", 400);
    }

    if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
      return err("Start and end times must be HH:MM", 400);
    }

    if (endTime <= startTime) {
      return err("End time must be after start time", 400);
    }

    const { rows: member } = await db.query(
      `
        SELECT id FROM users
        WHERE id = $1 AND "tenantId" = $2 AND role = 'staff'
        LIMIT 1
      `,
      [userId, user.tenantId],
    );

    if (!member.length) {
      return err("Staff member not found", 404);
    }

    const id = uuid();

    await db.query(
      `
        INSERT INTO staff_shifts (id, "tenantId", "userId", "dayOfWeek", "startTime", "endTime", note, "createdAt")
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        id,
        user.tenantId,
        userId,
        dayOfWeek,
        startTime,
        endTime,
        String(body.note || "").trim() || null,
        new Date().toISOString(),
      ],
    );

    return json({ success: true, shiftId: id }, 201);
  } catch (e) {
    console.error("Shift create error:", e);
    return err("Failed to add shift", 500);
  }
}

/**
 * DELETE /api/business/staff/shifts?id=...
 */
export async function DELETE(request) {
  const { user, error } = await requireModule(
    request,
    "teams",
    "orders",
    "delete",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const url = new URL(request.url);

    const id = url.searchParams.get("id");

    if (!id) {
      return err("Shift id is required", 400);
    }

    const { rows } = await db.query(
      `
        DELETE FROM staff_shifts
        WHERE id = $1 AND "tenantId" = $2
        RETURNING id
      `,
      [id, user.tenantId],
    );

    if (!rows[0]) {
      return err("Shift not found", 404);
    }

    return json({ success: true });
  } catch (e) {
    console.error("Shift delete error:", e);
    return err("Failed to delete shift", 500);
  }
}
