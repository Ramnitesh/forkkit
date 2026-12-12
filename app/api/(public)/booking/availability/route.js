import { getDb, ensureSchema } from "@/lib/mongodb";
import { getDayShifts } from "@/lib/business-hours";

import { json, err } from "@/api/_lib/helpers";

/*
 * Minutes-since-midnight for a stored `scheduledAt`.
 *
 * Bookings are normally written as naive-local text
 * ("YYYY-MM-DDTHH:mm:ss") by the storefront, where the digits already are
 * the wall clock. Older rows can carry an explicit UTC / offset suffix
 * ("...T11:33:00.000Z"), which must be converted to the server's local
 * wall clock to line up with the slots rendered on screen - same
 * treatment the previous `new Date(scheduledAt).getHours()` gave them.
 */
function timeOfDay(value) {
  if (typeof value !== "string") return null;

  if (/[Zz]$|[+-]\d{2}:?\d{2}$/.test(value)) {
    const parsed = new Date(value);

    if (Number.isNaN(parsed.getTime())) return null;

    return parsed.getHours() * 60 + parsed.getMinutes();
  }

  const match = value.match(/^\d{4}-\d{2}-\d{2}[T ](\d{1,2}):(\d{2})/);

  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;

  return hours * 60 + minutes;
}

function timeToMinutes(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/);

  if (!match) return null;

  return Number(match[1]) * 60 + Number(match[2]);
}

function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * GET /api/booking/availability
 *
 * Per-slot availability for a tenant on a date, resource-aware.
 *
 * - Tenants with no resources keep the classic capacity of 1: any
 *   overlapping booking closes the slot.
 * - Tenants with N resources keep capacity N: a slot stays open while at
 *   least one table/room/bed is free, which mirrors the guard in
 *   POST /api/booking. `?resourceId=` narrows the pool to a single
 *   resource (capacity 1), `?outletId=` scopes the pool to one branch.
 *
 * Overlap is half-open `[start, start + slotMinutes)` so a booking that
 * starts mid-grid (19:15 with a 30-minute slot) correctly closes 19:00.
 */
export async function GET(request) {
  try {
    const db = getDb();

    await ensureSchema();

    const { searchParams } = new URL(request.url);
    const tenantSlug = searchParams.get("tenantSlug");
    const date = searchParams.get("date");

    const isDateValue = (value) =>
      /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));

    /*
     * A stay request carries `checkIn` + `checkOut` instead of `date`, so
     * `date` is only required for the slot engine.
     */
    const stayCheckIn = searchParams.get("checkIn");

    const stayCheckOut = searchParams.get("checkOut");

    const isStayRequest =
      isDateValue(stayCheckIn) && isDateValue(stayCheckOut);

    if (!tenantSlug || (!date && !isStayRequest)) {
      return err("tenantSlug and date are required", 400);
    }

    if (date && !isDateValue(date)) {
      return err("invalid date", 400);
    }

    /* GET TENANT */
    const { rows: tenantRows } = await db.query(
      `
      SELECT id, template, "prepTimeMins", "businessHours"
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

    /* -------------------------------------------------------
      STAY MODE (hotel / guest house)

      `/booking` asks for a room across a date range rather than a
      time slot. Presence of `checkIn` + `checkOut` switches the
      response to a per-room remaining count, using the resource's
      `stockQty` (number of identical rooms): what is free on the
      busiest night in [checkIn, checkOut), as POST /api/booking
      checks it.

      Kept above the slot engine so the two models never mix.
    ------------------------------------------------------- */

    if (isStayRequest) {
      const inDate = new Date(`${stayCheckIn}T00:00:00`);

      const outDate = new Date(`${stayCheckOut}T00:00:00`);

      const nights = Math.round(
        (outDate.getTime() - inDate.getTime()) / 86400000,
      );

      if (nights < 1) {
        return err("check-out must be after check-in", 400);
      }

      const outletId = searchParams.get("outletId");

      const { rows: resourceRows } = await db.query(
        `
          SELECT id, name, type, capacity, "stockQty", price, images
          FROM resources
          WHERE "tenantId" = $1
            AND "isActive" = true
            AND ($2::text IS NULL OR "outletId" = $2::text)
          ORDER BY "orderIndex", name
        `,
        [tenant.id, outletId],
      );

      /*
       * Units taken on the busiest night, per room. Only stays overlapping
       * the requested range count, and a row without an explicit `checkOut`
       * is a single night so legacy rows still occupy their date. The count
       * only rises on a check-in day, so those days (and ours) are the only
       * ones to look at.
       */
      const { rows: stayRows } = await db.query(
        `
          WITH booked AS (
            SELECT
              br."resourceId",
              LEFT(o."scheduledAt", 10) AS first_night,
              COALESCE(o."checkOut", (LEFT(o."scheduledAt", 10)::date + 1)::text) AS leaves,
              COALESCE(br.quantity, 1)::int AS units
            FROM orders o
            JOIN booking_resources br
              ON br."bookingId" = o."bookingId"
             AND br."tenantId" = o."tenantId"
            WHERE o."tenantId" = $1
              AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
              AND o.status NOT IN ('cancelled')
              AND LEFT(o."scheduledAt", 10) < $2
              AND COALESCE(
                    o."checkOut",
                    (LEFT(o."scheduledAt", 10)::date + 1)::text
                  ) > $3

            UNION ALL

            SELECT
              o."resourceId",
              LEFT(o."scheduledAt", 10),
              COALESCE(o."checkOut", (LEFT(o."scheduledAt", 10)::date + 1)::text),
              COALESCE((o.customer->'resourceQuantities'->>o."resourceId")::int, 1)
            FROM orders o
            WHERE o."tenantId" = $1
              AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
              AND o.status NOT IN ('cancelled')
              AND o."resourceId" IS NOT NULL
              AND LEFT(o."scheduledAt", 10) < $2
              AND COALESCE(
                    o."checkOut",
                    (LEFT(o."scheduledAt", 10)::date + 1)::text
                  ) > $3
              AND (
                o."bookingId" IS NULL
                OR NOT EXISTS (
                  SELECT 1
                  FROM booking_resources legacy_br
                  WHERE legacy_br."bookingId" = o."bookingId"
                    AND legacy_br."tenantId" = o."tenantId"
                )
              )
          ),
          nights AS (
            SELECT $3::text AS night
            UNION
            SELECT first_night FROM booked WHERE first_night > $3
          )
          SELECT "resourceId", MAX(total)::int AS count
          FROM (
            SELECT b."resourceId", SUM(b.units) AS total
            FROM nights n
            JOIN booked b ON b.first_night <= n.night AND b.leaves > n.night
            GROUP BY b."resourceId", n.night
          ) per_night
          GROUP BY "resourceId"
        `,
        [tenant.id, stayCheckOut, stayCheckIn],
      );

      const bookedMap = Object.fromEntries(
        stayRows.map((row) => [row.resourceId, Number(row.count || 0)]),
      );

      const rooms = resourceRows.map((resource) => {
        const stockQty = Math.max(1, Number(resource.stockQty || 1));

        const booked = bookedMap[resource.id] || 0;

        const remaining = Math.max(0, stockQty - booked);

        return {
          id: resource.id,
          name: resource.name,
          type: resource.type,
          capacity: resource.capacity,
          stockQty,
          price: resource.price,
          images: resource.images || [],
          booked,
          remaining,
          available: remaining > 0,
        };
      });

      return json({
        mode: "stay",
        checkIn: stayCheckIn,
        checkOut: stayCheckOut,
        nights,
        rooms,
        resourceAvailability: Object.fromEntries(
          rooms.map((room) => [
            room.id,
            {
              stockQty: room.stockQty,
              booked: room.booked,
              remaining: room.remaining,
              available: room.available,
            },
          ]),
        ),
      });
    }

    /*
     * Slot interval derived from the tenant's average prep/service time.
     */
    const slotMinutes = Math.min(
      120,
      Math.max(15, Number(tenant.prepTimeMins) || 15),
    );

    /* -------------------------------------------------------
      RESOURCE POOL (capacity)
    ------------------------------------------------------- */

    const resourceId = searchParams.get("resourceId");

    const outletId = searchParams.get("outletId");

    const { rows: resourceRows } = await db.query(
      `
        SELECT id, COALESCE("stockQty", 1) AS "stockQty"
        FROM resources
        WHERE "tenantId" = $1
          AND "isActive" = true
          AND ($2::text IS NULL OR "outletId" = $2::text)
        ORDER BY "orderIndex", name
      `,
      [tenant.id, outletId],
    );

    const resourceCount = resourceRows.length;

    /*
     * With a specific resource picked, only that resource can block the
     * slot - and it must belong to this tenant (and to the outlet being
     * browsed, when one is selected).
     */
    let poolIds = resourceRows.map((resource) => resource.id);

    if (resourceId) {
      if (!poolIds.includes(resourceId)) {
        return err("resource not found", 404);
      }

      poolIds = [resourceId];
    }

    const hasResources = resourceCount > 0;

    const stockByResource = Object.fromEntries(
      resourceRows.map((resource) => [
        resource.id,
        Math.max(1, Number(resource.stockQty || 1) || 1),
      ]),
    );

    const capacity = hasResources
      ? resourceId
        ? stockByResource[resourceId] || 1
        : Object.values(stockByResource).reduce(
            (sum, stock) => sum + stock,
            0,
          )
      : 1;

    /* -------------------------------------------------------
      SAME-DAY ACTIVE BOOKINGS
    ------------------------------------------------------- */

    /*
     * Cancelled bookings must not close a slot - the storefront and the
     * business dashboard both treat them as free again.
     */
    const { rows: bookings } = await db.query(
      `
        SELECT id, "resourceId", "scheduledAt", customer, units
        FROM (
          SELECT
            o.id,
            br."resourceId",
            o."scheduledAt",
            o.customer,
            COALESCE(br.quantity, 1)::int AS units
          FROM orders o
          JOIN booking_resources br
            ON br."bookingId" = o."bookingId"
           AND br."tenantId" = o."tenantId"
          WHERE o."tenantId" = $1
            AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
            AND o.status NOT IN ('cancelled')
            AND o."scheduledAt" IS NOT NULL
            AND o."scheduledAt" LIKE $2

          UNION ALL

          SELECT
            o.id,
            o."resourceId",
            o."scheduledAt",
            o.customer,
            COALESCE(
              (o.customer->'resourceQuantities'->>o."resourceId")::int,
              1
            )::int AS units
          FROM orders o
          WHERE o."tenantId" = $1
            AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
            AND o.status NOT IN ('cancelled')
            AND o."resourceId" IS NOT NULL
            AND o."scheduledAt" IS NOT NULL
            AND o."scheduledAt" LIKE $2
            AND (
              o."bookingId" IS NULL
              OR NOT EXISTS (
                SELECT 1
                FROM booking_resources legacy_br
                WHERE legacy_br."bookingId" = o."bookingId"
                  AND legacy_br."tenantId" = o."tenantId"
              )
            )
        ) bookings
        ORDER BY "scheduledAt" ASC
    `,
      [tenant.id, `${date}%`],
    );

    /*
     * Occupied windows per resource.
     *
     * Existing bookings store a start time only, so the end is derived
     * from the slot length - same approximation as staff-availability.js.
     *
     * Bookings without a resource (the guest picked "Any") cannot be
     * attributed to a specific table, so they are kept aside instead of
     * consuming pool capacity. This mirrors POST /api/booking, which only
     * counts distinct known resourceIds when deciding whether a slot is
     * full.
     */
    const occupied = new Map();

    let unattributed = [];

    for (const booking of bookings) {
      const start = timeOfDay(booking.scheduledAt);

      if (start === null) continue;

      const window = { start, end: start + slotMinutes };

      const quantity = Math.max(1, Number(booking.units || 1) || 1);

      if (!booking.resourceId) {
        unattributed.push({ ...window, quantity });

        continue;
      }

      const windows = occupied.get(booking.resourceId) || [];

      windows.push({ ...window, quantity });

      occupied.set(booking.resourceId, windows);
    }

    /*
     * How much of the pool is taken for a slot starting at `slotStart`.
     * Without resources the tenant has a single unnamed capacity, so any
     * overlapping booking (attributed or not) closes the slot.
     */
    function bookedCount(slotStart) {
      const slotEnd = slotStart + slotMinutes;

      const overlaps = (window) =>
        window.start < slotEnd && window.end > slotStart;

      if (!hasResources) {
        if (unattributed.some(overlaps)) return 1;

        for (const windows of occupied.values()) {
          if (windows.some(overlaps)) return 1;
        }

        return 0;
      }

      let count = 0;

      for (const id of poolIds) {
        const windows = (occupied.get(id) || []).filter(overlaps);

        count += windows.reduce(
          (sum, window) => sum + (window.quantity || 1),
          0,
        );
      }

      return count;
    }

    /* -------------------------------------------------------
      SLOT GRID (mirrors the storefront slot engine)
    ------------------------------------------------------- */

    const slotAvailability = {};

    const bookedSlots = [];

    const slotStarts = [];

    for (const shift of getDayShifts(tenant.businessHours, date)) {
      const openMinutes = timeToMinutes(shift.open);
      const closeMinutes = timeToMinutes(shift.close);

      if (openMinutes === null || closeMinutes === null) continue;

      /* Last appointment can start `slotMinutes` before closing. */
      const lastSlot = closeMinutes - slotMinutes;

      for (
        let minutes = openMinutes;
        minutes <= lastSlot;
        minutes += slotMinutes
      ) {
        slotStarts.push(minutes);

        const booked = bookedCount(minutes);

        const remaining = Math.max(0, capacity - booked);

        const available = remaining > 0;

        slotAvailability[minutesToTime(minutes)] = {
          booked,
          capacity,
          remaining,
          available,
        };

        if (!available) {
          bookedSlots.push(minutesToTime(minutes));
        }
      }
    }

    const resourceAvailability = Object.fromEntries(
      resourceRows.map((resource) => {
        const stockQty = stockByResource[resource.id];

        const booked = slotStarts.reduce((max, start) => {
          const overlaps = (window) =>
            window.start < start + slotMinutes &&
            window.end > start;

          const taken = (occupied.get(resource.id) || [])
            .filter(overlaps)
            .reduce((sum, window) => sum + (window.quantity || 1), 0);

          return Math.max(max, taken);
        }, 0);

        const remaining = Math.max(0, stockQty - booked);

        return [
          resource.id,
          { stockQty, booked, remaining, available: remaining > 0 },
        ];
      }),
    );

    return json({
      date,
      capacity,
      hasResources,
      resourceCount,
      slotMinutes,
      resourceAvailability,
      /*
       * Fully-booked slot times only. Kept for existing consumers; the
       * storefront reads `slotAvailability` to show how many tables are
       * left instead of just a binary taken/free flag.
       */
      bookedSlots,
      slotAvailability,
    });
  } catch (error) {
    console.error("BOOKING AVAILABILITY ERROR:", error);

    return err(error?.message || "Unable to load booking availability", 500);
  }
}