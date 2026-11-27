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
 * Normalize resource selections, including how many units of each resource
 * the booking claims. A resource row can represent several identical tables,
 * rooms, chairs or seats through its `stockQty`; ids alone cannot express
 * "two of this room", so quantities travel beside them everywhere.
 *
 * Accepts:
 *   ["room-a", "room-b"]                       -> one unit each
 *   { "room-a": 2, "room-b": 1 }               -> two units of room-a
 *   [{ id: "room-a", quantity: 2 }]            -> same, in order
 *
 * Repeated ids are summed, never duplicated as separate join rows.
 */
export function normalizeResourceSelections(value) {
  const selections = [];
  const byId = new Map();

  const add = (rawId, rawQuantity) => {
    const id = nullableText(rawId);

    if (!id) return;

    const quantity = Math.trunc(Number(rawQuantity));

    if (!Number.isFinite(quantity) || quantity < 1) return;

    const existing = byId.get(id);

    if (existing) {
      existing.quantity += quantity;
      return;
    }

    const selection = { id, quantity };

    byId.set(id, selection);
    selections.push(selection);
  };

  const consume = (input) => {
    if (Array.isArray(input)) {
      for (const item of input) {
        if (item && typeof item === "object") {
          add(item.id || item.resourceId, item.quantity ?? item.qty ?? 1);
        } else {
          add(item, 1);
        }
      }

      return;
    }

    if (input && typeof input === "object") {
      for (const [id, quantity] of Object.entries(input)) {
        add(id, quantity);
      }

      return;
    }

    add(input, 1);
  };

  consume(value);

  return selections;
}

/** Map form of `normalizeResourceSelections`, for JSON snapshots. */
export function resourceQuantityMap(value) {
  return Object.fromEntries(
    normalizeResourceSelections(value).map(({ id, quantity }) => [
      id,
      quantity,
    ]),
  );
}

const DEFAULT_RESOURCE_SLOT_MINUTES = 60;

const pad2 = (value) => String(value).padStart(2, "0");

function dateOnly(value, fallback = new Date()) {
  const text = String(value || "").trim();

  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);

  const parsed = new Date(text || fallback);

  if (Number.isNaN(parsed.getTime())) {
    return `${fallback.getFullYear()}-${pad2(fallback.getMonth() + 1)}-${pad2(fallback.getDate())}`;
  }

  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
}

function shiftDate(dateText, days) {
  const parsed = new Date(`${dateText}T00:00:00`);

  parsed.setDate(parsed.getDate() + days);

  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
}

/**
 * Stored scheduling values are naive-local text most of the time, but older
 * rows can carry a UTC/offset suffix. Both become an instant so a POS slot
 * can be compared with bookings around midnight or across a stay.
 */
function instantOf(value, fallbackDate, fallbackMinutes) {
  const text = String(value || "").trim();

  if (!text) {
    return new Date(
      `${fallbackDate}T${pad2(Math.floor(fallbackMinutes / 60))}:${pad2(fallbackMinutes % 60)}:00`,
    ).getTime();
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return new Date(`${text}T12:00:00`).getTime();
  }

  if (/[Zz]$|[+-]\d{2}:?\d{2}$/.test(text)) {
    const parsed = new Date(text);

    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
  }

  const match = text.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}):(\d{2})/);

  if (match) {
    return new Date(
      `${match[1]}T${pad2(Number(match[2]))}:${match[3]}:00`,
    ).getTime();
  }

  const parsed = new Date(text);

  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

function bookingWindow(record, { fallbackDate, slotMinutes, nowMinutes }) {
  const start = instantOf(record.scheduledAt, fallbackDate, nowMinutes);

  if (start === null) return null;

  const nights = Math.max(1, Math.trunc(Number(record.nights || 1)) || 1);
  const isStay = Boolean(record.checkOut) || nights > 1;

  if (!isStay) {
    return {
      start,
      end: start + Math.max(1, slotMinutes) * 60_000,
    };
  }

  const end = record.checkOut
    ? instantOf(record.checkOut, dateOnly(record.scheduledAt), 12 * 60)
    : start + nights * 86_400_000;

  return end !== null && end > start ? { start, end } : null;
}

const windowsOverlap = (left, right) =>
  Boolean(left && right && left.start < right.end && right.start < left.end);

/**
 * Remaining units per resource for a requested date/time.
 *
 * `stockQty` is the number of identical units the row represents. Existing
 * bookings claim units only when their window overlaps the requested one;
 * cancelled bookings and the record currently being edited are excluded.
 * The linked `bookings` rows are authoritative, with legacy orders that
 * never got a booking row kept as a fallback.
 */
export async function getResourceBookingAvailability(db, {
  tenantId,
  resourceIds = [],
  scheduledAt,
  checkOut,
  nights,
  outletId,
  excludeOrderId,
  slotMinutes = DEFAULT_RESOURCE_SLOT_MINUTES,
}) {
  const ids = normalizeResourceIds(resourceIds);

  if (!tenantId || ids.length === 0) return {};

  const now = new Date();
  const fallbackDate = dateOnly(scheduledAt, now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const requestedWindow = bookingWindow(
    { scheduledAt, checkOut, nights },
    { fallbackDate, slotMinutes, nowMinutes },
  );

  const [resourceRows, bookingRows] = await Promise.all([
    db.query(
      `
        SELECT id, "stockQty"
        FROM resources
        WHERE "tenantId" = $1
          AND "isActive" = true
          AND id = ANY($2::text[])
      `,
      [tenantId, ids],
    ),
    db.query(
      `
        WITH linked AS (
          SELECT
            br."resourceId",
            COALESCE(br.quantity, 1)::int AS units,
            b."scheduledAt",
            b."checkOut",
            b.nights,
            b."outletId",
            b.id AS "bookingId",
            NULL::text AS "orderId",
            b.status
          FROM bookings b
          JOIN booking_resources br
            ON br."bookingId" = b.id
           AND br."tenantId" = b."tenantId"
          WHERE b."tenantId" = $1
            AND LOWER(COALESCE(b.status, '')) <> 'cancelled'
        ),
        legacy AS (
          SELECT
            o."resourceId",
            COALESCE(
              (o.customer->'resourceQuantities'->>o."resourceId")::int,
              1
            )::int AS units,
            o."scheduledAt",
            o."checkOut",
            o.nights,
            o."outletId",
            o."bookingId",
            o.id AS "orderId",
            o.status
          FROM orders o
          WHERE o."tenantId" = $1
            AND o."resourceId" IS NOT NULL
            AND o."scheduledAt" IS NOT NULL
            AND LOWER(COALESCE(o.status, '')) <> 'cancelled'
            AND (
              LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
              OR (
                LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
                AND NULLIF(o."scheduledAt", '') IS NOT NULL
              )
            )
            AND (
              o."bookingId" IS NULL
              OR NOT EXISTS (
                SELECT 1
                FROM booking_resources br2
                WHERE br2."bookingId" = o."bookingId"
                  AND br2."tenantId" = o."tenantId"
              )
            )
        )
        SELECT *
        FROM (
          SELECT * FROM linked
          UNION ALL
          SELECT * FROM legacy
        ) claims
        WHERE "scheduledAt" ~ '^\\d{4}-\\d{2}-\\d{2}'
          AND LEFT("scheduledAt", 10)::date BETWEEN $2::date AND $3::date
          AND ($4::text IS NULL OR "outletId" = $4)
          AND ($5::text IS NULL OR "orderId" IS NULL OR "orderId" <> $5)
          AND (
            $5::text IS NULL
            OR "bookingId" IS NULL
            OR "bookingId" <> ('booking_' || $5)
          )
      `,
      [
        tenantId,
        shiftDate(fallbackDate, -1),
        shiftDate(fallbackDate, 2),
        outletId || null,
        excludeOrderId || null,
      ],
    ),
  ]);

  const bookedById = new Map(ids.map((id) => [id, 0]));

  for (const row of bookingRows.rows) {
    if (!bookedById.has(row.resourceId)) continue;

    const window = bookingWindow(row, {
      fallbackDate,
      slotMinutes,
      nowMinutes,
    });

    if (!windowsOverlap(requestedWindow, window)) continue;

    bookedById.set(
      row.resourceId,
      bookedById.get(row.resourceId) + Math.max(1, Number(row.units || 1) || 1),
    );
  }

  return Object.fromEntries(
    resourceRows.rows.map((resource) => {
      const stockQty = Math.max(
        1,
        Math.trunc(Number(resource.stockQty || 1)) || 1,
      );
      const booked = bookedById.get(resource.id) || 0;
      const remaining = Math.max(0, stockQty - booked);

      return [
        resource.id,
        {
          stockQty,
          booked,
          remaining,
          available: remaining > 0,
        },
      ];
    }),
  );
}

/**
 * Validate resource lines and re-price them from the database.
 *
 * The POS cart sends a resource's advertised price with each line, the same
 * way a product line carries its price. That is a display value: the tenant's
 * `resources.price` and `stockQty` are authoritative, so an edited cart (or
 * an old tab holding a stale price) cannot quietly under-charge a room or
 * claim more units than the row represents.
 *
 * Returns normalized items with resource lines corrected, plus the ids and
 * quantities the booking layer should persist. Non-resource/service lines are
 * left untouched.
 */
export async function applyResourcePricing(db, {
  tenantId,
  items = [],
  resourceQuantities,
  resourceIds = [],
  scheduledAt,
  checkOut,
  nights,
  outletId,
  excludeOrderId,
  slotMinutes,
}) {
  const normalizedItems = Array.isArray(items) ? items : [];

  const lineSelections = [];

  for (const item of normalizedItems) {
    const id = item?.resourceId || (item?._resource ? item.productId : null);

    if (!id) continue;

    lineSelections.push({
      id,
      quantity: Number(item.qty || 1),
    });
  }

  const requestedResourceIds = normalizeResourceIds([
    ...(Array.isArray(resourceIds) ? resourceIds : []),
    ...lineSelections.map((selection) => selection.id),
    ...(resourceQuantities &&
    typeof resourceQuantities === "object" &&
    !Array.isArray(resourceQuantities)
      ? Object.keys(resourceQuantities)
      : []),
  ]);

  if (requestedResourceIds.length === 0) {
    return {
      ok: true,
      items: normalizedItems,
      resourceIds: [],
      resourceId: null,
      resourceQuantities: {},
      resourceAvailability: {},
    };
  }

  const { rows } = await db.query(
    `
      SELECT id, name, price, "stockQty"
      FROM resources
      WHERE "tenantId" = $1
        AND "isActive" = true
        AND id = ANY($2::text[])
    `,
    [tenantId, requestedResourceIds],
  );

  const byId = new Map(rows.map((row) => [row.id, row]));

  if (requestedResourceIds.some((id) => !byId.has(id))) {
    return {
      ok: false,
      error: "One or more selected resources are not available",
    };
  }

  /*
   * A chosen slot narrows availability further: units already claimed by
   * overlapping bookings are gone even though the resource row itself is
   * active. The current record is excluded so an edit does not block itself.
   */
  const resourceAvailability =
    scheduledAt || checkOut
      ? await getResourceBookingAvailability(db, {
          tenantId,
          resourceIds: requestedResourceIds,
          scheduledAt,
          checkOut,
          nights,
          outletId,
          excludeOrderId,
          slotMinutes,
        })
      : {};

  const explicitQuantities =
    resourceQuantities &&
    typeof resourceQuantities === "object" &&
    !Array.isArray(resourceQuantities) &&
    Object.keys(resourceQuantities).length > 0
      ? resourceQuantities
      : null;

  const selections = normalizeResourceSelections(
    explicitQuantities || (lineSelections.length ? lineSelections : requestedResourceIds),
  );

  const validatedQuantities = {};
  const stockById = new Map();

  for (const selection of selections) {
    const resource = byId.get(selection.id);
    const stockQty = Math.max(1, Math.trunc(Number(resource?.stockQty || 1)) || 1);
    const remaining =
      resourceAvailability[selection.id]?.remaining ?? stockQty;

    if (selection.quantity > stockQty) {
      return {
        ok: false,
        error: `Only ${stockQty} ${resource?.name || "resource"} can be booked`,
      };
    }

    if (selection.quantity > remaining) {
      return {
        ok: false,
        error: `Only ${remaining} ${resource?.name || "resource"} available at this time`,
      };
    }

    validatedQuantities[selection.id] = selection.quantity;
    stockById.set(selection.id, stockQty);
  }

  const pricedItems = normalizedItems.map((item) => {
    const id = item?.resourceId || (item?._resource ? item.productId : null);
    const resource = id ? byId.get(id) : null;

    if (!resource) return item;

    return {
      ...item,
      qty: Math.min(
        validatedQuantities[id] || Number(item.qty || 1),
        stockById.get(id) || 1,
      ),
      /* Authoritative price, not the cart's cached display value. */
      unitPrice: Math.max(0, Number(resource.price || 0) || 0),
    };
  });

  return {
    ok: true,
    items: pricedItems,
    resourceIds: selections.map((selection) => selection.id),
    resourceId: selections[0]?.id || null,
    resourceQuantities: validatedQuantities,
    resourceAvailability,
  };
}

/**
 * Persist the resources a booking uses. The booking row keeps its first
 * resource in `bookings.resourceId` for compatibility with older readers;
 * `booking_resources` is the authoritative many-to-many list.
 */
async function insertBookingResources(db, {
  bookingId,
  tenantId,
  resourceIds,
  resourceSelections,
  resourceQuantities,
  createdAt,
}) {
  const hasQuantities =
    Boolean(resourceQuantities) || Array.isArray(resourceSelections);

  let selections;

  if (hasQuantities) {
    const explicit = normalizeResourceSelections(resourceQuantities || {});
    const coveredIds = new Set(explicit.map((item) => item.id));

    selections = [
      ...explicit,
      ...normalizeResourceSelections(resourceSelections || []).filter(
        (item) => !coveredIds.has(item.id),
      ),
    ];
  } else {
    selections = normalizeResourceSelections(resourceIds);
  }

  if (!bookingId || !tenantId || selections.length === 0) return;

  await db.query(
    `
      INSERT INTO booking_resources (
        "bookingId", "resourceId", "tenantId", "createdAt", quantity
      )
      SELECT $1, item.id, $2, $3, item.quantity
      FROM unnest($4::text[], $5::int[]) AS item(id, quantity)
      ON CONFLICT ("bookingId", "resourceId")
      DO UPDATE SET quantity = EXCLUDED.quantity
    `,
    [
      bookingId,
      tenantId,
      createdAt,
      selections.map((selection) => selection.id),
      selections.map((selection) => selection.quantity),
    ],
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
      resourceSelections: input.resourceSelections,
      resourceQuantities: input.resourceQuantities,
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

/** Read the units of each resource attached to one booking. */
export async function getBookingResourceQuantities(db, tenantId, bookingId) {
  if (!tenantId || !bookingId) return {};

  const { rows } = await db.query(
    `
      SELECT "resourceId", quantity
      FROM booking_resources
      WHERE "tenantId" = $1 AND "bookingId" = $2
      ORDER BY "createdAt" ASC, "resourceId" ASC
    `,
    [tenantId, bookingId],
  );

  return Object.fromEntries(
    rows.map((row) => [row.resourceId, Math.max(1, Number(row.quantity) || 1)]),
  );
}

/** Replace the resources attached to one booking. */
export async function setBookingResources(db, {
  tenantId,
  bookingId,
  resourceIds,
  resourceQuantities,
  resourceSelections,
  createdAt = new Date().toISOString(),
}) {
  if (!tenantId || !bookingId) return [];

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
    resourceIds,
    resourceSelections,
    resourceQuantities,
    createdAt,
  });

  return normalizeResourceIds(resourceIds);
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
