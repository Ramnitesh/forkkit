/*
 * Units left per resource for a slot or stay, and pricing resource lines from
 * the database for counter orders.
 */
import { normalizeResourceIds, normalizeResourceSelections } from "./booking-fields.js";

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
 *
 * Claims are not filtered by outlet: a resource id is one physical thing, so a
 * booking taken anywhere (or online, with no outlet) uses it up.
 */
export async function getResourceBookingAvailability(db, {
  tenantId,
  resourceIds = [],
  scheduledAt,
  checkOut,
  nights,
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
          AND ($4::text IS NULL OR "orderId" IS NULL OR "orderId" <> $4)
          AND (
            $4::text IS NULL
            OR "bookingId" IS NULL
            OR "bookingId" <> ('booking_' || $4)
          )
      `,
      [
        tenantId,
        shiftDate(fallbackDate, -1),
        shiftDate(fallbackDate, 2),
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
  excludeOrderId,
  slotMinutes,
}) {
  const normalizedItems = Array.isArray(items) ? items : [];

  const lineSelections = [];
  /* How many lines name each resource. */
  const lineCounts = new Map();

  for (const item of normalizedItems) {
    const id = item?.resourceId || (item?._resource ? item.productId : null);

    if (!id) continue;

    lineCounts.set(id, (lineCounts.get(id) || 0) + 1);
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

  /*
   * A resource on several lines keeps each line's own quantity, and the claim
   * checked against stock is their total.
   */
  const isRepeated = (id) => lineCounts.get(id) > 1;
  const lineQuantity = (item) => Math.max(1, Math.trunc(Number(item.qty || 1)) || 1);
  const lineTotals = new Map();

  for (const item of normalizedItems) {
    const id = item?.resourceId || (item?._resource ? item.productId : null);

    if (id) lineTotals.set(id, (lineTotals.get(id) || 0) + lineQuantity(item));
  }

  const selections = normalizeResourceSelections(
    explicitQuantities || (lineSelections.length ? lineSelections : requestedResourceIds),
  ).map((selection) =>
    isRepeated(selection.id)
      ? { ...selection, quantity: lineTotals.get(selection.id) }
      : selection,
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
      qty: isRepeated(id)
        ? lineQuantity(item)
        : Math.min(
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
