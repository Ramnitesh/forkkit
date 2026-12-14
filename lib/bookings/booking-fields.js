/*
 * Booking types, sources, columns and the clean-up of submitted values,
 * including which resources and how many units a booking claims.
 */
import { DEFAULT_ORDER_STATUS, normalizeOrderStatus } from "../orders/order-status.js";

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

/**
 * Booking status uses the same canonical vocabulary as the rest of the
 * engine for now. Keeping one vocabulary means the existing booking
 * workflow settings keep working without a second status system.
 */
export function normalizeBookingStatus(value, fallback = DEFAULT_ORDER_STATUS) {
  return normalizeOrderStatus(value) || fallback;
}

export function nullableText(value) {
  const text = String(value ?? "").trim();

  return text || null;
}

export function positiveInteger(value) {
  const number = Math.trunc(Number(value));

  return Number.isFinite(number) && number > 0 ? number : null;
}

export function bookingGuests(customer) {
  const guests = Number(customer?.guests);

  return Number.isInteger(guests) && guests > 0 ? guests : null;
}

/** Derive the booking type for a legacy order row. */
export function legacyBookingType(row) {
  const mode = normalizeBookingType(row.mode);

  if (mode === "appointment" || mode === "reservation") return mode;

  const resourceType = normalizeBookingType(row.resourceType);

  if (resourceType) return resourceType;

  return "booking";
}
