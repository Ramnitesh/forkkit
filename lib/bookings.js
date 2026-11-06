import { v4 as uuid } from "uuid";

import {
  DEFAULT_ORDER_STATUS,
  normalizeOrderStatus,
} from "./order-status.js";

/* =========================================================
   RESOURCE → BOOKING → ORDER

   A booking is the time-bound claim on a resource (table, room,
   chair, seat, parking spot, workstation, equipment). The order is
   the bill / fulfilment record and may be linked with `bookingId`.
   Bookings can exist without an order, and one booking can own
   several orders (initial charge plus extras).

   Scheduling fields deliberately stay `text` for now, matching the
   existing `orders.scheduledAt`/`checkOut` convention. Moving them
   to `timestamptz` is a separate migration because the current
   availability engine compares naive-local wall-clock strings.
========================================================= */

export const BOOKING_TYPES = [
  "booking",
  "table",
  "spot",
  "appointment",
  "reservation",
  "room",
  "bed",
  "seat",
  "parking",
  "workstation",
  "chair",
  "stay",
  "other",
];

export const BOOKING_SOURCES = [
  "online",
  "walk_in",
  "manual",
  "legacy_order",
];

export const BOOKING_COLUMNS = `
  id,
  "tenantId",
  "tenantSlug",
  "outletId",
  "customerId",
  customer,
  "resourceId",
  "assignedStaffId",
  "scheduledAt",
  "checkOut",
  nights,
  guests,
  status,
  source,
  "bookingType",
  notes,
  occasion,
  "createdBy",
  "createdAt",
  "updatedAt"
`;

export const BOOKING_PROJECTION = `SELECT ${BOOKING_COLUMNS} FROM bookings`;

/** Normalize a stored/submitted booking type. Unknown values become null. */
export function normalizeBookingType(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  return BOOKING_TYPES.includes(normalized) ? normalized : null;
}

/** Normalize a stored/submitted booking source. Unknown values become null. */
export function normalizeBookingSource(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  return BOOKING_SOURCES.includes(normalized) ? normalized : null;
}

/** De-duplicate and trim a list of resource ids, preserving order. */
export function normalizeResourceIds(value) {
  const input = Array.isArray(value) ? value : value ? [value] : [];
  const seen = new Set();
  const ids = [];

  for (const item of input) {
    const id = nullableText(item);

    if (!id || seen.has(id)) continue;

    seen.add(id);
    ids.push(id);
  }

  return ids;
}

/**
 * Persist the resources a booking uses. The booking row keeps its first
 * resource in `bookings.resourceId` for compatibility with older readers;
 * `booking_resources` is the authoritative many-to-many list.
 */
async function insertBookingResources(db, { bookingId, tenantId, resourceIds, createdAt }) {
  const ids = normalizeResourceIds(resourceIds);

  if (!bookingId || !tenantId || ids.length === 0) return;

  await db.query(
    `
      INSERT INTO booking_resources ("bookingId", "resourceId", "tenantId", "createdAt")
      SELECT $1, resource_id, $2, $3
      FROM unnest($4::text[]) AS resource_id
      ON CONFLICT ("bookingId", "resourceId") DO NOTHING
    `,
    [bookingId, tenantId, createdAt, ids],
  );
}

/**
 * Booking status uses the same canonical vocabulary as the rest of the
 * engine for now. Keeping one vocabulary means the existing booking
 * workflow settings keep working without a second status system.
 */
export function normalizeBookingStatus(value, fallback = DEFAULT_ORDER_STATUS) {
  return normalizeOrderStatus(value) || fallback;
}

function nullableText(value) {
  const text = String(value ?? "").trim();

  return text || null;
}

function positiveInteger(value) {
  const number = Math.trunc(Number(value));

  return Number.isFinite(number) && number > 0 ? number : null;
}

function bookingGuests(customer) {
  const guests = Number(customer?.guests);

  return Number.isInteger(guests) && guests > 0 ? guests : null;
}

/** Derive the booking type for a legacy order row. */
function legacyBookingType(row) {
  const mode = normalizeBookingType(row.mode);

  if (mode === "appointment" || mode === "reservation") return mode;

  const resourceType = normalizeBookingType(row.resourceType);

  if (resourceType) return resourceType;

  return "booking";
}

/**
 * Create one booking.
 *
 * Accepts a database/pool as the first argument so the helper can be
 * used inside a transaction as well as from route handlers.
 */
export async function createBooking(db, input = {}) {
  const tenantId = nullableText(input.tenantId);

  if (!tenantId) {
    throw new Error("createBooking requires tenantId");
  }

  const now = new Date().toISOString();
  const id = input.id ? String(input.id) : uuid();
  const createdAt = nullableText(input.createdAt) || now;
  const updatedAt = nullableText(input.updatedAt) || createdAt;
  const customer = input.customer && typeof input.customer === "object"
    ? input.customer
    : null;
  const resourceIds = normalizeResourceIds([
    input.resourceId,
    ...(Array.isArray(input.resourceIds) ? input.resourceIds : []),
  ]);
  const primaryResourceId = nullableText(input.resourceId) || resourceIds[0] || null;

  const { rows } = await db.query(
    `
      INSERT INTO bookings (
        id,
        "tenantId",
        "tenantSlug",
        "outletId",
        "customerId",
        customer,
        "resourceId",
        "assignedStaffId",
        "scheduledAt",
        "checkOut",
        nights,
        guests,
        status,
        source,
        "bookingType",
        notes,
        occasion,
        "paymentStatus",
        "paymentAmount",
        "paymentSource",
        "createdBy",
        "createdAt",
        "updatedAt",
        "paymentTotal"
      )
      VALUES (
        $1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12,
        $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24
      )
      RETURNING ${BOOKING_COLUMNS}
    `,
    [
      id,
      tenantId,
      nullableText(input.tenantSlug),
      nullableText(input.outletId),
      nullableText(input.customerId),
      customer ? JSON.stringify(customer) : null,
      primaryResourceId,
      nullableText(input.assignedStaffId),
      nullableText(input.scheduledAt),
      nullableText(input.checkOut),
      positiveInteger(input.nights),
      positiveInteger(input.guests),
      normalizeBookingStatus(input.status),
      normalizeBookingSource(input.source) || "manual",
      normalizeBookingType(input.bookingType),
      nullableText(input.notes),
      nullableText(input.occasion),
      nullableText(input.paymentStatus) || "unpaid",
      nullableText(input.paymentAmount) || "0",
      nullableText(input.paymentSource),
      nullableText(input.createdBy),
      createdAt,
      updatedAt,
      nullableText(input.paymentTotal) || "0",
    ],
  );

  const booking = rows[0] || null;

  if (booking) {
    await insertBookingResources(db, {
      bookingId: booking.id,
      tenantId,
      resourceIds,
      createdAt,
    });
  }

  return booking;
}

/** Load one tenant-scoped booking. */
export async function getBookingById(db, tenantId, bookingId) {
  const { rows } = await db.query(
    `
      ${BOOKING_PROJECTION}
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [bookingId, tenantId],
  );

  return rows[0] || null;
}

/** Read the resource ids attached to one booking, in insertion order. */
export async function getBookingResourceIds(db, tenantId, bookingId) {
  if (!tenantId || !bookingId) return [];

  const { rows } = await db.query(
    `
      SELECT "resourceId"
      FROM booking_resources
      WHERE "tenantId" = $1 AND "bookingId" = $2
      ORDER BY "createdAt" ASC, "resourceId" ASC
    `,
    [tenantId, bookingId],
  );

  return rows.map((row) => row.resourceId);
}

/** Replace the resources attached to one booking. */
export async function setBookingResources(db, {
  tenantId,
  bookingId,
  resourceIds,
  createdAt = new Date().toISOString(),
}) {
  if (!tenantId || !bookingId) return [];

  const ids = normalizeResourceIds(resourceIds);

  await db.query(
    `
      DELETE FROM booking_resources
      WHERE "tenantId" = $1 AND "bookingId" = $2
    `,
    [tenantId, bookingId],
  );

  await insertBookingResources(db, {
    bookingId,
    tenantId,
    resourceIds: ids,
    createdAt,
  });

  return ids;
}

const LEGACY_BOOKING_WHERE = `
  o."tenantId" IS NOT NULL
  AND o."bookingId" IS NULL
  AND (
    LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
    OR (
      LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
      AND NULLIF(o."scheduledAt", '') IS NOT NULL
    )
  )
`;

/**
 * Backfill booking-like orders into the new `bookings` table.
 *
 * This is idempotent and runs from ensureSchema(). Existing order ids
 * are preserved; the generated booking id is deterministic
 * (`booking_<orderId>`) so a retry can safely resume without creating
 * a second booking for the same record.
 *
 * Returns the number of booking-like orders considered.
 */
export async function backfillBookings(db) {
  const { rows } = await db.query(
    `
      SELECT
        o.id,
        o."tenantId",
        o."tenantSlug",
        o."outletId",
        o."customerId",
        o.customer,
        o."resourceId",
        o."assignedStaffId",
        o."scheduledAt",
        o."checkOut",
        o.nights,
        o.status,
        o.mode,
        o.notes,
        o.occasion,
        o."createdAt",
        r.type AS "resourceType"
      FROM orders o
      LEFT JOIN resources r
        ON r.id = o."resourceId"
       AND r."tenantId" = o."tenantId"
      WHERE ${LEGACY_BOOKING_WHERE}
      ORDER BY o."createdAt" ASC
    `,
  );

  if (rows.length === 0) return 0;

  const write = async (connection) => {
    for (const row of rows) {
      const bookingId = `booking_${row.id}`;
      const createdAt = nullableText(row.createdAt) || new Date().toISOString();

      await connection.query(
        `
          INSERT INTO bookings (
            id,
            "tenantId",
            "tenantSlug",
            "outletId",
            "customerId",
            customer,
            "resourceId",
            "assignedStaffId",
            "scheduledAt",
            "checkOut",
            nights,
            guests,
            status,
            source,
            "bookingType",
            notes,
            occasion,
            "createdBy",
            "createdAt",
            "updatedAt"
          )
          VALUES (
            $1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12,
            $13, $14, $15, $16, $17, $18, $19, $20
          )
          ON CONFLICT (id) DO NOTHING
        `,
        [
          bookingId,
          row.tenantId,
          row.tenantSlug,
          row.outletId,
          row.customerId,
          row.customer ? JSON.stringify(row.customer) : null,
          row.resourceId,
          row.assignedStaffId,
          nullableText(row.scheduledAt),
          nullableText(row.checkOut),
          positiveInteger(row.nights),
          bookingGuests(row.customer),
          normalizeBookingStatus(row.status),
          "legacy_order",
          legacyBookingType(row),
          nullableText(row.notes),
          nullableText(row.occasion),
          null,
          createdAt,
          createdAt,
        ],
      );

      await insertBookingResources(connection, {
        bookingId,
        tenantId: row.tenantId,
        resourceIds: row.resourceId ? [row.resourceId] : [],
        createdAt,
      });

      await connection.query(
        `
          UPDATE orders
          SET "bookingId" = $1
          WHERE id = $2
            AND "tenantId" = $3
            AND "bookingId" IS NULL
        `,
        [bookingId, row.id, row.tenantId],
      );
    }
  };

  /*
   * Use a transaction when the caller gave us a pool. A bare Client
   * (e.g. a caller already inside a transaction) is used as-is.
   */
  if (typeof db.connect === "function") {
    const client = await db.connect();

    try {
      await client.query("BEGIN");
      await write(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } else {
    await write(db);
  }

  return rows.length;
}
