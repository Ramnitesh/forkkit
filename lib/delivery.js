/**
 * Delivery radius, serviceable PIN codes and distance-based fees.
 *
 * The tenant owns one optional `deliverySettings` JSONB object (Settings ->
 * Store -> Delivery details). It is resolved here so the storefront cart, the
 * checkout API and the settings editor all agree on the same rules.
 *
 * Shape (all fields optional - an empty object means "legacy behaviour"):
 *
 *   {
 *     radiusKm: 5,                 // max delivery distance; 0 = no maximum
 *     freeRadiusKm: 2,             // free delivery up to this distance
 *     perKmFee: 15,                // ₹ per km beyond freeRadiusKm; 0 = flat fee
 *     outOfRangeAction: "block",   // "block" | "warn" | "pickup"
 *     verificationMode: "auto",    // "auto" | "geo" | "pincode"
 *     servicePincodes: ["560001"], // optional whitelist; empty = all PINs
 *     note: "Delivery in 30-45 mins",
 *   }
 *
 * Verification follows the two consumer patterns the storefront emulates:
 * food businesses (restaurants, cafes, cloud kitchens, grocers) make the
 * customer share their current location, while retail shops ask for a PIN
 * code. "auto" derives that from the tenant's industry; the explicit "geo"
 * and "pincode" values let a business override it in Settings.
 *
 * Backward compatibility: tenants without `deliverySettings` keep the old
 * flat `tenant.deliveryFee` shown on every delivery order. Distance-based
 * pricing only kicks in when `perKmFee > 0` and the customer's distance is
 * known.
 *
 * This module has no React/toast dependency so it can run on the server
 * during checkout and in the browser while rendering the cart.
 */

import { getIndustryGroup } from "@/lib/pos/industry-config";

export const DELIVERY_OUT_OF_RANGE_ACTIONS = ["block", "warn", "pickup"];

export const DELIVERY_VERIFICATION_MODES = ["auto", "geo", "pincode"];

export const DEFAULT_DELIVERY_SETTINGS = {
  radiusKm: 0,
  freeRadiusKm: 0,
  perKmFee: 0,
  outOfRangeAction: "block",
  verificationMode: "auto",
  servicePincodes: [],
  note: "",
};

const MAX_RADIUS_KM = 500;
const MAX_PER_KM_FEE = 100000;
const MAX_PINCODES = 500;

const clampNumber = (value, min, max) => {
  const number = Number(value);

  if (!Number.isFinite(number)) return min;

  return Math.min(max, Math.max(min, number));
};

/** A valid Indian PIN code: 6 digits, first digit 1-9. */
export function normalizePincode(value) {
  const digits = String(value ?? "").replace(/\D/g, "");

  return /^[1-9][0-9]{5}$/.test(digits) ? digits : null;
}

/** Pull a valid PIN code out of a free-text address. */
export function extractPincode(address) {
  const match = String(address || "").match(/\b([1-9][0-9]{5})\b/);

  return match ? match[1] : null;
}

function normalizePincodes(value) {
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\s,;]+/)
      : [];

  const seen = new Set();

  return raw
    .map((entry) => String(entry || "").replace(/\D/g, ""))
    .filter((pin) => /^[1-9][0-9]{5}$/.test(pin))
    .filter((pin) => {
      if (seen.has(pin)) return false;

      seen.add(pin);

      return true;
    })
    .slice(0, MAX_PINCODES);
}

/**
 * Coerce anything the database or an old client might hold into the canonical
 * settings shape. Blank / invalid values fall back to the defaults rather than
 * throwing, so a half-written row can never break the storefront.
 */
export function normalizeDeliverySettings(value) {
  const raw = value && typeof value === "object" ? value : {};

  const radiusKm = clampNumber(raw.radiusKm, 0, MAX_RADIUS_KM);

  let freeRadiusKm = clampNumber(raw.freeRadiusKm, 0, MAX_RADIUS_KM);

  /*
   * A free radius larger than the maximum delivery radius would mean the
   * whole serviceable area is free; keep it bounded so the two fields never
   * disagree in a way the UI cannot show.
   */
  if (radiusKm > 0 && freeRadiusKm > radiusKm) {
    freeRadiusKm = radiusKm;
  }

  const outOfRangeAction = DELIVERY_OUT_OF_RANGE_ACTIONS.includes(
    raw.outOfRangeAction,
  )
    ? raw.outOfRangeAction
    : DEFAULT_DELIVERY_SETTINGS.outOfRangeAction;

  const verificationMode = DELIVERY_VERIFICATION_MODES.includes(
    raw.verificationMode,
  )
    ? raw.verificationMode
    : DEFAULT_DELIVERY_SETTINGS.verificationMode;

  return {
    radiusKm,
    freeRadiusKm,
    perKmFee: clampNumber(raw.perKmFee, 0, MAX_PER_KM_FEE),
    outOfRangeAction,
    verificationMode,
    servicePincodes: normalizePincodes(raw.servicePincodes),
    note: String(raw.note || "")
      .trim()
      .slice(0, 200),
  };
}

/** Resolve the effective delivery settings for a tenant row. */
export function resolveDeliverySettings(tenant) {
  return normalizeDeliverySettings(tenant?.deliverySettings);
}

/**
 * Which address proof the cart should ask for.
 *
 * Food businesses follow the Zomato/Swiggy model and require the customer's
 * current location, which also lets the cart price distance. Retail and other
 * order businesses follow the Myntra model and require a PIN code. A business
 * can override the default from Settings > Delivery details.
 */
export function resolveDeliveryVerificationMode(tenant, settings) {
  const normalized = settings
    ? normalizeDeliverySettings(settings)
    : resolveDeliverySettings(tenant);

  if (
    normalized.verificationMode === "geo" ||
    normalized.verificationMode === "pincode"
  ) {
    return normalized.verificationMode;
  }

  return getIndustryGroup(tenant || {}) === "food-beverage"
    ? "geo"
    : "pincode";
}

/** Store coordinates captured at signup, when available. */
export function getTenantCoordinates(tenant) {
  const latitude = Number(tenant?.location?.latitude);
  const longitude = Number(tenant?.location?.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

/**
 * Sanitize a store pinpoint coming from the settings client.
 *
 * Coordinates are validated rather than trusted, and the map link is rebuilt
 * from them so an arbitrary URL never reaches the database.
 */
export function normalizeTenantLocation(value, address = "") {
  if (!value || typeof value !== "object") return null;

  const latitude = Number(value.latitude);
  const longitude = Number(value.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
    address: String(value.address || address || "")
      .trim()
      .slice(0, 150),
    mapsUrl: `https://www.google.com/maps?q=${latitude},${longitude}`,
    capturedAt:
      typeof value.capturedAt === "string" && value.capturedAt
        ? value.capturedAt
        : new Date().toISOString(),
  };
}

/** Great-circle distance between two { latitude, longitude } points, in km. */
export function haversineKm(origin, destination) {
  if (!origin || !destination) return null;

  const toRadians = (degrees) => (Number(degrees) * Math.PI) / 180;

  const earthRadiusKm = 6371;

  const dLat = toRadians(destination.latitude - origin.latitude);
  const dLon = toRadians(destination.longitude - origin.longitude);

  const lat1 = toRadians(origin.latitude);
  const lat2 = toRadians(destination.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Delivery fee for a known distance.
 *
 * - No distance (or no per-km pricing) falls back to the tenant's flat fee.
 * - Inside `freeRadiusKm` the order is free.
 * - Beyond it, the customer pays `perKmFee` per started km past the free
 *   radius. Whole rupees keep the cart and the invoice identical.
 */
export function computeDeliveryFee({ settings, distanceKm, flatFee = 0 }) {
  const normalized = normalizeDeliverySettings(settings);
  const base = Math.max(0, Number(flatFee) || 0);

  const distance = Number(distanceKm);

  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(distance)) {
    return base;
  }

  const km = Math.max(0, distance);
  const freeRadiusKm = normalized.freeRadiusKm;
  const perKmFee = normalized.perKmFee;

  if (freeRadiusKm > 0 && km <= freeRadiusKm) {
    return 0;
  }

  if (perKmFee > 0) {
    const chargeableKm = Math.max(0, km - freeRadiusKm);

    return Math.ceil(chargeableKm) * perKmFee;
  }

  return base;
}

/**
 * Full delivery decision for a cart address / coordinate pair.
 *
 * Returns `action` so the caller can render and enforce the tenant's chosen
 * out-of-range behaviour:
 *   - "allow": deliver normally
 *   - "warn":  deliver but surface a warning
 *   - "pickup": delivery is refused, offer pickup
 *   - "block":  delivery is refused
 *
 * `eligible` is true for "allow" and "warn". The cart and the checkout API
 * both read the same object, so the client cannot submit an out-of-range
 * delivery order by hand-rolling a request.
 */
export function evaluateDelivery({
  tenant,
  address,
  coords,
  pincode,
  settings: settingsOverride,
} = {}) {
  const settings = settingsOverride
    ? normalizeDeliverySettings(settingsOverride)
    : resolveDeliverySettings(tenant);

  const verificationMode = resolveDeliveryVerificationMode(tenant, settings);

  const flatFee = Number(tenant?.deliveryFee) || 0;

  const storeCoords = getTenantCoordinates(tenant);

  const latitude = Number(coords?.latitude);
  const longitude = Number(coords?.longitude);

  const customerCoords =
    coords &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
      ? { latitude, longitude }
      : null;

  const rawDistance = customerCoords
    ? haversineKm(storeCoords, customerCoords)
    : null;

  const distanceKm =
    rawDistance === null ? null : Math.round(rawDistance * 10) / 10;

  /*
   * The cart always sends its dedicated PIN field (possibly empty) so a blank
   * field cannot be silently satisfied by digits elsewhere in the address.
   * Callers that do not send the field at all - an older client, or a food
   * order that only shares location - fall back to the address text.
   */
  const pinProvided = pincode !== undefined && pincode !== null;
  const pin = pinProvided ? normalizePincode(pincode) : extractPincode(address);

  const pinList = settings.servicePincodes;
  const pinLimited = pinList.length > 0;
  const pinAllowed = pinLimited
    ? pin
      ? pinList.includes(pin)
      : null
    : null;

  const radiusLimited = settings.radiusKm > 0;
  const locationShared = customerCoords !== null;

  const withinRadius =
    radiusLimited && distanceKm !== null
      ? distanceKm <= settings.radiusKm
      : null;

  let outOfRange = false;
  let reason = "";

  if (radiusLimited && withinRadius === false) {
    outOfRange = true;
    reason = `We deliver within ${settings.radiusKm} km. This address is about ${distanceKm} km away.`;
  } else if (pinLimited && pinAllowed === false) {
    outOfRange = true;
    reason = `We do not deliver to PIN code ${pin} yet.`;
  }

  /*
   * Food businesses must share their current location (Zomato/Swiggy style);
   * retail shops must enter a PIN code (Myntra style). This is independent of
   * whether a radius is configured: the proof is mandatory in its own right.
   * A PIN that is present but outside the whitelist is handled above as
   * out-of-range, so it can still honour "allow with a warning".
   */
  const verificationRequired =
    !outOfRange &&
    (verificationMode === "geo" ? !locationShared : !pin);

  if (verificationRequired) {
    reason =
      verificationMode === "geo"
        ? "Please share your current location so we can check delivery to your address and calculate the delivery fee."
        : "Enter your 6-digit PIN code so we can check delivery to your address.";
  }

  const action = outOfRange
    ? settings.outOfRangeAction
    : verificationRequired
      ? "verify"
      : "allow";

  const fee = computeDeliveryFee({
    settings,
    distanceKm,
    flatFee,
  });

  return {
    settings,
    verificationMode,
    distanceKm,
    locationShared,
    pin,
    pinProvided,
    pinLimited,
    pinAllowed,
    radiusLimited,
    withinRadius,
    outOfRange,
    verificationRequired,
    action,
    eligible: action === "allow" || action === "warn",
    fee,
    free:
      distanceKm !== null &&
      fee === 0 &&
      (settings.perKmFee > 0 || settings.freeRadiusKm > 0),
    /* A radius or distance fee is configured but we could not read distance. */
    requiresLocation:
      (radiusLimited || settings.perKmFee > 0) && distanceKm === null,
    reason,
  };
}
