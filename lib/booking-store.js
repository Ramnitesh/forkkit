/*
 * Saving and reading bookings and the resources attached to them.
 */
import { v4 as uuid } from "uuid";
import {
  BOOKING_COLUMNS,
  BOOKING_PROJECTION,
  normalizeBookingType,
  normalizeBookingSource,
  normalizeResourceIds,
  normalizeResourceSelections,
  normalizeBookingStatus,
  nullableText,
  positiveInteger,
} from "./booking-fields.js";

/**
 * Persist the resources a booking uses. The booking row keeps its first
 * resource in `bookings.resourceId` for compatibility with older readers;
 * `booking_resources` is the authoritative many-to-many list.
 */
export async function insertBookingResources(db, {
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
