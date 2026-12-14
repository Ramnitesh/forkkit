/*
 * Whether the rooms, tables or slot a booking asks for are free. Used by
 * POST /api/booking. A failure carries the status and message to answer with.
 */
import { storeInstant } from "../core/store-time.mjs";

/* Every requested resource must be this store's, active and within its stock. */
export async function findBookingResources(db, tenantId, requestedSelections, requestedResourceIds) {
  /*
   * A booking may claim several resources (several rooms, a room plus
   * parking). Every submitted id must belong to this tenant and be active;
   * the first one remains the primary resource for older readers.
   */
  let selectedResources = [];
  let validatedResourceIds = [];
  let validatedResourceId = null;
  let validatedResourceQuantities = {};

  if (requestedSelections.length > 0) {
    const { rows: resourceRows } = await db.query(
      `
        SELECT id, name, price, "stockQty"
        FROM resources
        WHERE "tenantId" = $1
          AND "isActive" = true
          AND id = ANY($2::text[])
      `,
      [tenantId, requestedResourceIds],
    );

    if (resourceRows.length !== requestedSelections.length) {
      return { ok: false, status: 400, error: "Selected resource is not available" };
    }

    const byId = new Map(resourceRows.map((row) => [row.id, row]));

    for (const selection of requestedSelections) {
      const resource = byId.get(selection.id);
      const stockQty = Math.max(1, Number(resource?.stockQty || 1) || 1);

      if (selection.quantity > stockQty) {
        return { ok: false, status: 400, error: `Only ${stockQty} ${resource?.name || "resource"} can be booked` };
      }

      selectedResources.push({
        ...resource,
        quantity: selection.quantity,
        stockQty,
      });
    }

    validatedResourceIds = selectedResources.map((row) => row.id);
    validatedResourceQuantities = Object.fromEntries(
      selectedResources.map((row) => [row.id, row.quantity]),
    );
    validatedResourceId = validatedResourceIds[0] || null;
  }

  return {
    ok: true,
    selectedResources,
    validatedResourceIds,
    validatedResourceId,
    validatedResourceQuantities,
  };
}

/*
 * Every booking occupies [start, start + slot length): the slot length follows
 * the store's preparation or service time, as the slot picker's route does.
 * `scheduledAt` is text in more than one shape (local, or with Z / an offset),
 * so rows are fetched by nearby date and compared as instants.
 */
async function bookingsOverlapping(db, tenantId, start, slotMs) {
  const day = (offset) => new Date(start + offset * 86400000).toISOString().slice(0, 10);
  const { rows } = await db.query(
    `
      SELECT br."resourceId", COALESCE(br.quantity, 1)::int AS units, o."scheduledAt"
      FROM orders o
      JOIN booking_resources br
        ON br."bookingId" = o."bookingId"
       AND br."tenantId" = o."tenantId"
      WHERE o."tenantId" = $1
        AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
        AND o.status NOT IN ('cancelled')
        AND LEFT(o."scheduledAt", 10) BETWEEN $2 AND $3

      UNION ALL

      SELECT
        o."resourceId",
        COALESCE((o.customer->'resourceQuantities'->>(o."resourceId"))::int, 1),
        o."scheduledAt"
      FROM orders o
      WHERE o."tenantId" = $1
        AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
        AND o.status NOT IN ('cancelled')
        AND LEFT(o."scheduledAt", 10) BETWEEN $2 AND $3
        AND (
          o."bookingId" IS NULL
          OR NOT EXISTS (
            SELECT 1
            FROM booking_resources legacy_br
            WHERE legacy_br."bookingId" = o."bookingId"
              AND legacy_br."tenantId" = o."tenantId"
          )
        )
    `,
    [tenantId, day(-2), day(2)],
  );

  return rows
    .map((row) => ({ ...row, start: storeInstant(row.scheduledAt) }))
    .filter((row) => Math.abs(row.start - start) < slotMs);
}

/* The most units in use at any one moment of the slot starting at `start`. */
function busiestMoment(bookings, start, slotMs) {
  const moments = [start, ...bookings.map((row) => row.start).filter((at) => at > start)];

  return Math.max(
    ...moments.map((moment) =>
      bookings
        .filter((row) => row.start <= moment && moment < row.start + slotMs)
        .reduce((units, row) => units + row.units, 0),
    ),
  );
}

async function isSlotFree(db, tenant, scheduledDate, selectedResources) {
  const slotMs = Math.min(120, Math.max(15, Number(tenant.prepTimeMins || 15))) * 60 * 1000;
  const start = scheduledDate.getTime();
  const bookings = await bookingsOverlapping(db, tenant.id, start, slotMs);
  const { rows: resources } = await db.query(
    `SELECT id, COALESCE("stockQty", 1)::int AS "stockQty", "isActive" FROM resources WHERE "tenantId" = $1`,
    [tenant.id],
  );

  /* One booking may claim several units of a table or chair. */
  if (selectedResources.length > 0) {
    return selectedResources.every((selection) => {
      const stock = resources.find((row) => row.id === selection.id)?.stockQty ?? 1;
      const taken = busiestMoment(bookings.filter((row) => row.resourceId === selection.id), start, slotMs);
      return taken + selection.quantity <= stock;
    });
  }

  /* A store without resources takes one booking at a time. */
  const active = resources.filter((row) => row.isActive);
  if (active.length === 0) return bookings.length === 0;

  /* "Any" resource: full only when every active unit is taken. */
  const pool = active.reduce((units, row) => units + row.stockQty, 0);
  return busiestMoment(bookings.filter((row) => row.resourceId), start, slotMs) < pool;
}

export async function checkBookingAvailability(db, {
  tenant,
  scheduledDate,
  scheduledAt,
  isStay,
  checkOutDate,
  selectedResources,
  validatedResourceIds,
}) {
  /*
   * Load overlap state.
   *
   * Two models live here:
   *   - Slot bookings (table/spot/appointment): a resource is free unless
   *     an overlapping booking already occupies the slot window.
   *   - Stays (hotel/guest house): the room is blocked for every night in
   *     [checkIn, checkOut), and a resource row carries `stockQty` identical
   *     rooms, so up to that many stays may overlap.
   *
   * No resource chosen: guests can still get in while any table/room is
   * free, so no hard overlap check applies (resources are assigned by
   * the business once the request lands).
   */
  let overlappingBookings = [];

  let stayNights = null;

  if (isStay) {
    /* Check-in is the date part of scheduledAt; check-out is its own date. */
    const checkIn = String(scheduledAt).slice(0, 10);

    const inDate = new Date(`${checkIn}T00:00:00`);

    const outDate = new Date(`${checkOutDate}T00:00:00`);

    if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) {
      return { ok: false, status: 400, error: "invalid check-in or check-out date" };
    }

    stayNights = Math.round((outDate.getTime() - inDate.getTime()) / 86400000);

    if (stayNights < 1) {
      return { ok: false, status: 400, error: "check-out must be after check-in" };
    }

    if (validatedResourceIds.length > 0) {
      /*
       * Check every chosen room, not just the primary one. A room is refused
       * when the busiest night in [checkIn, checkOut) has fewer free units
       * than requested. The count only rises on a check-in day, so those
       * days (and ours) are the only ones to look at.
       */
      for (const selection of selectedResources) {
        const { rows } = await db.query(
          `
            WITH booked AS (
              SELECT
                LEFT(o."scheduledAt", 10) AS first_night,
                COALESCE(o."checkOut", (LEFT(o."scheduledAt", 10)::date + 1)::text) AS leaves,
                COALESCE(br.quantity, 1)::int AS units
              FROM orders o
              JOIN booking_resources br
                ON br."bookingId" = o."bookingId"
               AND br."tenantId" = o."tenantId"
              WHERE o."tenantId" = $1
                AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
                AND br."resourceId" = $2
                AND o.status NOT IN ('cancelled')
                AND LEFT(o."scheduledAt", 10) < $3
                AND COALESCE(
                      o."checkOut",
                      (LEFT(o."scheduledAt", 10)::date + 1)::text
                    ) > $4

              UNION ALL

              SELECT
                LEFT(o."scheduledAt", 10),
                COALESCE(o."checkOut", (LEFT(o."scheduledAt", 10)::date + 1)::text),
                COALESCE((o.customer->'resourceQuantities'->>$2)::int, 1)
              FROM orders o
              WHERE o."tenantId" = $1
                AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
                AND o."resourceId" = $2
                AND o.status NOT IN ('cancelled')
                AND LEFT(o."scheduledAt", 10) < $3
                AND COALESCE(
                      o."checkOut",
                      (LEFT(o."scheduledAt", 10)::date + 1)::text
                    ) > $4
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
              SELECT $4::text AS night
              UNION
              SELECT first_night FROM booked WHERE first_night > $4
            )
            SELECT 1
            WHERE COALESCE(
              (SELECT "stockQty" FROM resources WHERE id = $2 LIMIT 1),
              1
            ) < $5 + COALESCE(
              (
                SELECT MAX(total)
                FROM (
                  SELECT SUM(b.units) AS total
                  FROM nights n
                  JOIN booked b ON b.first_night <= n.night AND b.leaves > n.night
                  GROUP BY n.night
                ) per_night
              ),
              0
            )
          `,
          [
            tenant.id,
            selection.id,
            checkOutDate,
            checkIn,
            selection.quantity,
          ],
        );

        if (rows.length > 0) {
          overlappingBookings = rows;
          break;
        }
      }
    } else {
      /* No room picked: one room must be free in the pool on every night. */
      const { rows } = await db.query(
        `
          WITH booked AS (
            SELECT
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
              LEFT(o."scheduledAt", 10),
              COALESCE(o."checkOut", (LEFT(o."scheduledAt", 10)::date + 1)::text),
              COALESCE((o.customer->'resourceQuantities'->>(o."resourceId"))::int, 1)
            FROM orders o
            WHERE o."tenantId" = $1
              AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
              AND o."resourceId" IS NOT NULL
              AND o.status NOT IN ('cancelled')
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
          SELECT 1
          WHERE (
            SELECT COALESCE(SUM("stockQty"), 0)::int
            FROM resources
            WHERE "tenantId" = $1 AND "isActive" = true
          ) < 1 + COALESCE(
            (
              SELECT MAX(total)
              FROM (
                SELECT SUM(b.units) AS total
                FROM nights n
                JOIN booked b ON b.first_night <= n.night AND b.leaves > n.night
                GROUP BY n.night
              ) per_night
            ),
            0
          )
        `,
        [tenant.id, checkOutDate, checkIn],
      );

      overlappingBookings = rows;
    }
  } else if (!(await isSlotFree(db, tenant, scheduledDate, selectedResources))) {
    overlappingBookings = [true];
  }

  if (overlappingBookings.length > 0) {
    return { ok: false, status: 409, error: isStay
        ? "These rooms are no longer available for the selected dates. Please choose another room or dates."
        : "This time slot is no longer available. Please choose another time." };
  }

  return { ok: true, stayNights };
}

/*
 * The same check inside the transaction that saves the booking. The lock makes
 * one store's bookings queue here, so two requests cannot both take the last
 * table or room.
 */
export async function recheckBookingAvailability(client, wanted) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    `booking:${wanted.tenant.id}`,
  ]);
  return checkBookingAvailability(client, wanted);
}
