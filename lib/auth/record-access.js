/**
 * Who can see what on the Orders & Appointments page.
 *
 * Two independent gates decide whether a tenant may work with bookings,
 * and they answer different questions - so they are kept separate here
 * rather than collapsed into one boolean:
 *
 *   1. Business template (lib/business/business-capabilities.js) - can this kind
 *      of business ever take a booking? A bakery never can; a salon
 *      always does. This is not something a tenant pays to unlock.
 *
 *   2. Bookings feature - has this tenant activated the `bookings`
 *      entitlement? Bookings are a feature-marketplace entitlement now,
 *      so tenants without it are prompted to enable the feature.
 *
 * Orders are gated by the template alone. They are the business's core
 * transaction and are never held behind an upgrade.
 *
 * Grandfathering: a tenant that already has booking records keeps access
 * to them regardless of entitlement. Turning the feature off must never
 * orphan data the tenant already took - it should only stop new
 * bookings, which the storefront booking route enforces separately.
 *
 * This module is client-safe (no DB imports) so the orders page can
 * derive the same view the server computed without a second round trip.
 */

import { getRecordCapabilities } from "../business/business-capabilities";

/**
 * `mode` values that mean "this record is a booking".
 *
 * Must stay in step with the orders page's getRecordKind() and the
 * storefront booking route, which writes the same three values.
 */
export const BOOKING_MODES = ["booking", "appointment", "reservation"];

/** `mode` values that mean "this record is a product/service order". */
export const ORDER_MODES = ["pickup", "delivery", "dine-in"];

/**
 * Is this stored `mode` a booking? Case- and whitespace-insensitive, and
 * tolerant of a null/undefined mode (older records may not carry one).
 */
export function isBookingMode(mode) {
  return BOOKING_MODES.includes(
    String(mode || "")
      .trim()
      .toLowerCase(),
  );
}

/** Is this stored `mode` an order? */
export function isOrderMode(mode) {
  return ORDER_MODES.includes(
    String(mode || "")
      .trim()
      .toLowerCase(),
  );
}

/**
 * Classify one record exactly the way the list does, so a count taken
 * from SQL and a filter taken in JS can never disagree.
 *
 * `mode` is authoritative. A pickup/delivery/dine-in record stays an
 * order even when it carries a `scheduledAt` slot - that slot is when
 * the customer collects it, not an appointment. Only a record with no
 * recognised mode falls back to the presence of `scheduledAt`.
 */
export function getRecordKind(record) {
  const mode = String(record?.mode || "")
    .trim()
    .toLowerCase();

  if (isBookingMode(mode)) return "booking";

  if (isOrderMode(mode)) return "order";

  return record?.scheduledAt ? "booking" : "order";
}

/** Count the bookings in a list of records (for the tests / small pages). */
export function countBookings(records) {
  if (!Array.isArray(records)) return 0;

  return records.filter((record) => getRecordKind(record) === "booking").length;
}

/**
 * Resolve what a tenant may see on the Orders & Appointments page.
 *
 * @param {object} input
 * @param {string} input.template  - tenants.template, e.g. "restaurant".
 * @param {boolean} input.bookingsEntitled - the `bookings` feature is active.
 * @param {number} input.bookingCount - booking records the tenant already has.
 * @returns {{
 *   hasOrders: boolean,
 *   supportsBookings: boolean,
 *   bookingAvailable: boolean,
 *   bookingLocked: boolean,
 *   lockReason: "feature"|null,
 *   isService: boolean,
 *   bookingsEntitled: boolean,
 * }}
 */
export function getRecordAccess({ template, bookingsEntitled, bookingCount } = {}) {
  const caps = getRecordCapabilities(template);

  const entitled = bookingsEntitled === true;

  const hasExisting = Number(bookingCount || 0) > 0;

  /*
   * Bookings are no longer tied to the template: enabling the single
   * "Bookings, Appointments & Resources" feature (or already holding booking
   * records) makes the booking flow available even on a bakery or retail
   * store. Templates that normally book still show the upgrade prompt when
   * the feature is off and they have no existing bookings.
   */
  const supportsBookings = caps.hasBookings || entitled || hasExisting;

  const bookingAvailable = supportsBookings && (entitled || hasExisting);

  const bookingLocked = supportsBookings && !bookingAvailable;

  return {
    /* Orders follow the template alone and are never paywalled. */
    hasOrders: caps.hasOrders,

    supportsBookings,
    bookingAvailable,
    bookingLocked,

    /* "feature" is the only reason we ever ask a tenant to enable it. */
    lockReason: bookingLocked ? "feature" : null,

    isService: caps.isService,

    bookingsEntitled: entitled,
  };
}

/**
 * Copy for the upgrade state. Kept beside the decision so the page can
 * never word the upsell inconsistently with the rule that produced it,
 * and so it is assertable without rendering anything.
 *
 * @param {object} access - a getRecordAccess() result.
 * @returns {{ title: string, body: string, cta: string }|null} null when the
 *   tenant is not locked, so the caller can render nothing.
 */
export function describeBookingLock(access) {
  if (!access?.bookingLocked) return null;

  if (access.isService) {
    return {
      title: "Enable appointments",
      body: "Appointments are available with the Bookings & Appointments feature. Existing appointments stay here - enable the feature to start taking new ones.",
      cta: "Enable Bookings",
    };
  }

  return {
    title: "Enable bookings from customers",
    body: "Bookings & appointments are available with the Bookings & Appointments feature, so customers can reserve tables and book slots from your storefront. Orders and deliveries are unaffected.",
    cta: "Enable Bookings",
  };
}
