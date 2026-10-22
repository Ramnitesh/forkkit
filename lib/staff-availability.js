import { getDb, ensureSchema } from "./mongodb";

/* =========================================================
   STAFF AVAILABILITY CHECK

   Used when assigning (or rescheduling) a staff member to a
   booking. Verifies three things for a requested window:
     1. The staff member belongs to the tenant and is active.
     2. A weekly shift (staff_shifts) covers the requested slot.
     3. The staff member is not marked absent / on leave for that
        date (staff_attendance).
     4. No other active booking overlaps the slot for that staff
        member (double-booking guard).

   Booking times are stored as naive-local "YYYY-MM-DDTHH:mm:ss"
   text (same convention as scheduledAt), so all comparisons run on
   plain local Date objects.

   The result is advisory: callers decide whether to hard-block or
   warn-and-allow. We return explicit reasons so the UI can show
   exactly why someone is unavailable.
========================================================= */

const NAIVE_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Parse a stored naive-local "YYYY-MM-DDTHH:mm:ss" into a local Date. */
function parseNaiveLocal(value) {
  if (typeof value !== "string") return null;

  const match = value.replace(" ", "T").match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/,
  );

  if (!match) return null;

  const [, y, mo, d, h, mi, s = "0"] = match;

  const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));

  if (Number.isNaN(date.getTime())) return null;

  return date;
}

/** "HH:MM" → minutes since midnight. */
function timeToMinutes(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/);

  if (!match) return null;

  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Check whether a staff member can take a booking in [start, end).
 *
 * @param {object} input
 * @param {string} input.tenantId
 * @param {string} input.staffId
 * @param {Date|string} input.start  - window start (Date, ISO, or naive-local text).
 * @param {Date|string} input.end    - window end.
 * @param {string} [input.excludeOrderId] - order to ignore (when rescheduling).
 * @param {number} [input.slotMinutes]    - slot length used to compute overlaps for *existing* bookings (defaults to tenant prepTimeMins, clamped 15–120).
 *
 * @returns {Promise<{available: boolean, reasons: string[], conflicts: Array}>}
 */
export async function checkStaffAvailability({
  tenantId,
  staffId,
  start,
  end,
  excludeOrderId = null,
  slotMinutes = null,
}) {
  if (!tenantId || !staffId) {
    return { available: false, reasons: ["Missing tenant or staff member"], conflicts: [] };
  }

  const startDate = typeof start === "string" ? parseNaiveLocal(start) : new Date(start);
  const endDate = typeof end === "string" ? parseNaiveLocal(end) : new Date(end);

  if (!startDate || !endDate || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
    return { available: false, reasons: ["Invalid time window"], conflicts: [] };
  }

  await ensureSchema();

  const db = getDb();

  const reasons = [];
  const conflicts = [];

  /* -------------------------------------------------------
     STAFF MEMBER (active, belongs to tenant)
  ------------------------------------------------------- */

  const { rows: staffRows } = await db.query(
    `
      SELECT id FROM users
      WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
      LIMIT 1
    `,
    [staffId, tenantId],
  );

  if (!staffRows.length) {
    return {
      available: false,
      reasons: ["Staff member is not active in this business"],
      conflicts: [],
    };
  }

  /* -------------------------------------------------------
     WEEKLY SHIFT COVERAGE
  ------------------------------------------------------- */

  const dayOfWeek = startDate.getDay();

  const { rows: shiftRows } = await db.query(
    `
      SELECT "startTime", "endTime"
      FROM staff_shifts
      WHERE "tenantId" = $1 AND "userId" = $2 AND "dayOfWeek" = $3
    `,
    [tenantId, staffId, dayOfWeek],
  );

  const shiftCovers = (shiftRows || []).some((shift) => {
    const startMins = timeToMinutes(shift.startTime);
    const endMins = timeToMinutes(shift.endTime);

    if (startMins === null || endMins === null) return false;

    const windowStartMins = startDate.getHours() * 60 + startDate.getMinutes();
    const windowEndMins = endDate.getHours() * 60 + endDate.getMinutes();

    /*
     * Booking touches the shift if its window starts before the
     * shift ends AND ends after the shift starts. Minutes are
     * compared in end-exclusive fashion to match the rest of the
     * booking engine.
     */
    return windowStartMins < endMins && windowEndMins > startMins;
  });

  if (!shiftCovers) {
    reasons.push("No shift covers this time on that day");
  }

  /* -------------------------------------------------------
     ATTENDANCE for the booking date
  ------------------------------------------------------- */

  const dateKey =
    `${startDate.getFullYear()}-` +
    `${String(startDate.getMonth() + 1).padStart(2, "0")}-` +
    `${String(startDate.getDate()).padStart(2, "0")}`;

  const { rows: attendanceRows } = await db.query(
    `
      SELECT status FROM staff_attendance
      WHERE "tenantId" = $1 AND "userId" = $2 AND date = $3
      LIMIT 1
    `,
    [tenantId, staffId, dateKey],
  );

  const attendanceStatus = attendanceRows[0]?.status || "present";

  if (attendanceStatus === "absent") {
    reasons.push("Marked absent on this date");
  } else if (attendanceStatus === "leave") {
    reasons.push("On leave this date");
  }

  /* -------------------------------------------------------
     OVERLAPPING BOOKINGS for the same staff member
  ------------------------------------------------------- */

  /*
   * Find same-day active bookings assigned to this staff member,
   * then compute each one's end locally. Existing bookings don't
   * store an end time, so we approximate with the tenant's prep
   * time (clamped), mirroring the storefront slot engine.
   */
  let slotLength = null;

  if (slotMinutes == null) {
    const { rows: tenantRows } = await db.query(
      `
        SELECT "prepTimeMins" FROM tenants WHERE id = $1 LIMIT 1
      `,
      [tenantId],
    );

    const prep = Number(tenantRows[0]?.prepTimeMins || 15);

    slotLength = Math.min(120, Math.max(15, Number.isFinite(prep) ? prep : 15));
  } else {
    slotLength = Number(slotMinutes);
  }

  const { rows: bookingRows } = await db.query(
    `
      SELECT id, "scheduledAt"
      FROM orders
      WHERE "tenantId" = $1
        AND "assignedStaffId" = $2
        AND status NOT IN ('cancelled', 'completed')
        AND "scheduledAt" IS NOT NULL
        AND "scheduledAt" LIKE $3
      ${
        excludeOrderId
          ? `AND id <> ${"$4"}`
          : ""
      }
    `,
    excludeOrderId
      ? [tenantId, staffId, `${dateKey}%`, excludeOrderId]
      : [tenantId, staffId, `${dateKey}%`],
  );

  for (const booking of bookingRows || []) {
    const bookingStart = parseNaiveLocal(booking.scheduledAt);

    if (!bookingStart) continue;

    const bookingEnd = new Date(bookingStart.getTime() + slotLength * 60 * 1000);

    const overlaps = startDate < bookingEnd && endDate > bookingStart;

    if (overlaps) {
      conflicts.push({
        orderId: booking.id,
        scheduledAt: booking.scheduledAt,
      });
    }
  }

  if (conflicts.length) {
    reasons.push(`Already has ${conflicts.length} overlapping booking${conflicts.length === 1 ? "" : "s"}`);
  }

  return {
    available: reasons.length === 0,
    reasons,
    conflicts,
  };
}