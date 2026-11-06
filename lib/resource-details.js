/**
 * Shared shape for bookable resources (tables, rooms, beds, seats…).
 *
 * The storefront and the business editor both render amenity chips, so
 * the list is normalised in one place: blank entries dropped, duplicates
 * removed case-insensitively, each label trimmed and length-capped, and
 * the whole list bounded so a room card cannot grow without limit.
 */

export const MAX_RESOURCE_AMENITIES = 16;

export const MAX_RESOURCE_DESCRIPTION = 600;

/**
 * Sentinel id for the virtual resource card that gathers bookings with no
 * table / room / bed / seat. It is never written to the resources table;
 * the API recognises it on read and returns only unlinked bookings.
 */
export const UNMAPPED_RESOURCE_ID = "__unmapped__";

const UNMAPPED_RESOURCE_DESCRIPTION =
  "Bookings that are not linked to any table, room, bed or seat.";

/**
 * Build the virtual directory entry. Kept in one place so the list card and
 * the inline detail panel describe the same thing.
 */
export function makeUnmappedResource(overrides = {}) {
  return {
    id: UNMAPPED_RESOURCE_ID,
    name: "Other / Unmapped",
    type: "other",
    zone: null,
    capacity: null,
    stockQty: 1,
    price: 0,
    images: [],
    description: UNMAPPED_RESOURCE_DESCRIPTION,
    amenities: [],
    isActive: true,
    isUnmapped: true,
    bookingsToday: 0,
    bookingsTotal: 0,
    todayBookings: [],
    ...overrides,
  };
}

export function normalizeResourceAmenities(value) {
  if (!Array.isArray(value)) return [];

  const seen = new Set();
  const amenities = [];

  for (const entry of value) {
    if (typeof entry !== "string") continue;

    const label = entry.trim();

    if (!label) continue;

    const key = label.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    amenities.push(label.slice(0, 60));

    if (amenities.length >= MAX_RESOURCE_AMENITIES) break;
  }

  return amenities;
}

export function normalizeResourceDescription(value) {
  if (typeof value !== "string") return null;

  const description = value.trim().slice(0, MAX_RESOURCE_DESCRIPTION);

  return description || null;
}
