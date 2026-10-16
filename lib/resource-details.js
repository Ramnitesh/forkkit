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
