/*
 * Per-tenant payment settings.
 *
 * Stored on `tenants.paymentSettings` (jsonb) and normalized on every write
 * and read so a half-formed value from an older client can never widen what
 * the storefront offers. The storefront reads the same resolver to decide
 * which payment options to show at checkout.
 *
 * Shape today:
 *   {
 *     cod: { enabled, note }
 *   }
 *
 *   - cod.enabled: offer "Cash on delivery" at checkout.
 *   - cod.note:    a short line shown above the COD option, e.g. "Keep exact
 *                  change ready." Optional.
 *
 * Everything is optional; an absent/legacy value resolves to the defaults.
 */

export const DEFAULT_PAYMENT_SETTINGS = {
  cod: { enabled: false, note: "" },
};

const MAX_NOTE = 240;

/**
 * Clamp an arbitrary stored/requested value into the canonical shape.
 * Idempotent: normalizing a normalized value returns the same value.
 */
export function normalizePaymentSettings(value) {
  const raw =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  const codRaw =
    raw.cod && typeof raw.cod === "object" && !Array.isArray(raw.cod)
      ? raw.cod
      : {};

  /*
   * Accept both the nested shape and a legacy flat `codEnabled` / `codNote`
   * so a value written before this helper existed still reads correctly.
   */
  const enabled = Boolean(codRaw.enabled ?? raw.codEnabled);

  const note = String(codRaw.note ?? raw.codNote ?? "")
    .trim()
    .slice(0, MAX_NOTE);

  return { cod: { enabled, note } };
}

/** Resolve the effective payment settings for a tenant row/object. */
export function resolvePaymentSettings(tenant) {
  return normalizePaymentSettings(tenant?.paymentSettings);
}

/** Whether this tenant offers Cash on Delivery at checkout. */
export function isCodEnabled(tenant) {
  return resolvePaymentSettings(tenant).cod.enabled;
}
