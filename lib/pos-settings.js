/*
 * Per-tenant order types.
 *
 * The register's fulfillment switch (Dine-in / Pickup / Delivery) and the
 * storefront cart used to be fixed by the business template. A restaurant
 * that only does takeaway had no way to hide Dine-in, and a bakery could not
 * opt into Delivery. This stores the tenant's chosen subset on
 * `tenants.posSettings` (jsonb):
 *
 *   {
 *     modes: ["pickup", "delivery"]
 *   }
 *
 * Only the three fulfillment modes belong here. Appointment/booking registers
 * keep their mode from the business type and never expose this switch.
 *
 * The stored value is only an override: the register still intersects it with
 * the modes the business type can support. Clearing it (or storing an empty /
 * unusable value) falls back to the template defaults.
 */

export const POS_FULFILLMENT_MODES = ["dine-in", "pickup", "delivery"];

const lower = (value) => String(value || "").trim().toLowerCase();

export function isPosFulfillmentMode(value) {
  return POS_FULFILLMENT_MODES.includes(lower(value));
}

/**
 * Clamp an arbitrary stored/requested value into the canonical shape.
 * Returns null when nothing usable remains, so the caller can fall back to
 * the business type's defaults.
 */
export function normalizePosSettings(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;

  const modes = [];

  for (const value of Array.isArray(input.modes) ? input.modes : []) {
    const mode = lower(value);

    if (POS_FULFILLMENT_MODES.includes(mode) && !modes.includes(mode)) {
      modes.push(mode);
    }
  }

  return modes.length ? { modes } : null;
}

/**
 * Resolve the tenant's effective fulfillment modes, restricted to the modes
 * their business type supports. The result keeps the order of `allowedModes`
 * so the first entry stays the safest default for a fresh register.
 */
export function resolvePosModes(tenant, allowedModes = POS_FULFILLMENT_MODES) {
  const allowed = (Array.isArray(allowedModes) ? allowedModes : [])
    .map(lower)
    .filter((mode, index, list) => {
      return POS_FULFILLMENT_MODES.includes(mode) && list.indexOf(mode) === index;
    });

  if (!allowed.length) return [];

  const stored = normalizePosSettings(tenant?.posSettings)?.modes || null;

  if (!stored) return allowed;

  const selected = allowed.filter((mode) => stored.includes(mode));

  return selected.length ? selected : allowed;
}
