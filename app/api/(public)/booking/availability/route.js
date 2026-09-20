import { getDb, ensureSchema } from "@/lib/mongodb";
import { supportsBookings } from "@/lib/business-capabilities";

import { json, err } from "@/api/_lib/helpers";

/** GET /api/booking/availability — booked 15-minute slots for a tenant/date. */
export async function GET(request) {
  try {
    const db = getDb();

    await ensureSchema();

    const { searchParams } = new URL(request.url);
    const tenantSlug = searchParams.get("tenantSlug");
    const date = searchParams.get("date");

    if (!tenantSlug || !date) {
      return err("tenantSlug and date are required", 400);
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return err("invalid date", 400);
    }

    /* GET TENANT */
    const { rows: tenantRows } = await db.query(
      `
      SELECT id, template, "prepTimeMins"
      FROM tenants
      WHERE slug=$1
      LIMIT 1
    `,
      [tenantSlug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("tenant not found", 404);
    }

    if (!supportsBookings(tenant.template)) {
      return err("This business does not accept online bookings", 403);
    }

    /*
    Get all bookings for this tenant on this date.

    Your booking POST stores:
      mode = "booking"
      scheduledAt = requested date/time
  */

    const { rows: bookings } = await db.query(
      `
      SELECT
        id,
        "scheduledAt"
      FROM orders
      WHERE "tenantId"=$1
        AND mode='booking'
        AND "scheduledAt" IS NOT NULL
        AND DATE("scheduledAt")=$2::date
      ORDER BY "scheduledAt" ASC
    `,
      [tenant.id, date],
    );

    const bookedSlots = [];

    for (const booking of bookings) {
      if (!booking.scheduledAt) continue;

      const scheduled = new Date(booking.scheduledAt);

      if (Number.isNaN(scheduled.getTime())) continue;

      const hours = String(scheduled.getHours()).padStart(2, "0");
      const minutes = String(scheduled.getMinutes()).padStart(2, "0");

      bookedSlots.push(`${hours}:${minutes}`);
    }

    return json({
      date,
      capacity: 1,
      // Slot interval derived from the tenant's average prep/service time.
      slotMinutes: tenant
        ? Math.min(120, Math.max(15, Number(tenant.prepTimeMins) || 15))
        : 15,
      bookedSlots: [...new Set(bookedSlots)],
    });
  } catch (error) {
    console.error("BOOKING AVAILABILITY ERROR:", error);

    return err(error?.message || "Unable to load booking availability", 500);
  }
}