/**
 * Tenant-wide settings for bookable resources.
 *
 * Amenities are usually owned by the individual room/table, but a hotel often
 * has facilities shared by every room ("Free Wi-Fi", "Air conditioning"). The
 * Resources page lets an owner keep that shared list in one place and switch
 * it on; the storefront then sees one merged amenity list per resource, so no
 * reader has to know where each label came from.
 */

import { normalizeResourceAmenities } from "@/lib/bookings/resource-details.js";

export const DEFAULT_RESOURCE_SETTINGS = {
  commonAmenities: [],
  applyCommonAmenities: false,
};

/**
 * Clamp an untrusted settings payload to the canonical shape. A malformed or
 * half-written value falls back to "off" rather than leaking arbitrary JSON
 * into the storefront.
 */
export function normalizeResourceSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...DEFAULT_RESOURCE_SETTINGS };
  }

  return {
    commonAmenities: normalizeResourceAmenities(value.commonAmenities),
    applyCommonAmenities: value.applyCommonAmenities === true,
  };
}

/**
 * Merge the common list into a resource's own amenities when the owner opted
 * in. De-duplicated case-insensitively, with the resource's own spelling kept
 * so a manually edited label is never silently rewritten.
 */
export function resolveResourceAmenities(resource, settings) {
  const own = normalizeResourceAmenities(resource?.amenities);

  const normalized = normalizeResourceSettings(settings);

  if (!normalized.applyCommonAmenities) return own;

  const seen = new Set(own.map((label) => label.toLowerCase()));

  const merged = [...own];

  for (const label of normalized.commonAmenities) {
    const key = label.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    merged.push(label);
  }

  return merged;
}
