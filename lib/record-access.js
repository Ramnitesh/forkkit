/**
 * Who can see what on the Orders & Appointments page.
 *
 * Two independent gates decide whether a tenant may work with bookings,
 * and they answer different questions — so they are kept separate here
 * rather than collapsed into one boolean:
 *
 *   1. Business template (lib/business-capabilities.js) — can this kind
 *      of business ever take a booking? A bakery never can; a salon
 *      always does. This is not something a tenant pays to unlock.
 *
 *   2. Subscription plan — has this tenant paid for the plan that
 *      includes bookings? Bookings ship with the Growth plan, so Free and
 *      Business tenants are prompted to upgrade. This is a *plan* gate,
 *      not a feature-marketplace gate: bookings are a headline Growth
 *      benefit, so they are sold with the plan rather than as a
 *      separately-priced add-on.
 *
 * Orders are gated by the template alone. They are the business's core
 * transaction and are never held behind an upgrade.
 *
 * Grandfathering: a tenant that already has booking records keeps access
 * to them regardless of plan. Downgrading must never orphan data the
 * tenant already took — it should only stop new bookings, which the
 * storefront booking route enforces separately.
 *
 * This module is client-safe (no DB imports) so the orders page can
 * derive the same view the server computed without a second round trip.
 */

import { getRecordCapabilities } from "./business-capabilities";

/**
 * Plan slugs whose feature list includes bookings & appointments.
 *
 * Kept as an explicit allowlist rather than a denylist so that an
 * unknown or newly-added plan fails *closed* (no bookings) instead of
 * silently unlocking them. A new plan must be added here deliberately.
 *
 * Must be kept in step with the seeded plan feature lists in
 * lib/mongodb.js → seedSubscriptionPlans.
 */
export const BOOKING_PLAN_SLUGS = ["growth"];

/** The plan we point locked tenants at. */
export const BOOKINGS_PLAN_SLUG = "growth";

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
 * order even when it carries a `scheduledAt` slot — that slot is when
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
 * Does this plan include bookings? Unknown slugs return false on purpose.
 */
export function planIncludesBookings(planSlug) {
  const normalized = String(planSlug || "")
    .trim()
    .toLowerCase();

  if (!normalized) return false;

  return BOOKING_PLAN_SLUGS.includes(normalized);
}

/**
 * Resolve what a tenant may see on the Orders & Appointments page.
 *
 * @param {object} input
 * @param {string} input.template  — tenants.template, e.g. "restaurant".
 * @param {string} input.planSlug — the tenant's effective plan slug.
 * @param {number} input.bookingCount — booking records the tenant already has.
 * @returns {{
 *   hasOrders: boolean,
 *   supportsBookings: boolean,
 *   bookingAvailable: boolean,
 *   bookingLocked: boolean,
 *   lockReason: "plan"|null,
 *   isService: boolean,
 *   planSlug: string,
 *   bookingPlanSlug: string,
 * }}
 */
export function getRecordAccess({ template, planSlug, bookingCount } = {}) {
  const caps = getRecordCapabilities(template);

  const normalizedPlan = String(planSlug || "")
    .trim()
    .toLowerCase();

  const entitled = planIncludesBookings(normalizedPlan);

  const hasExisting = Number(bookingCount || 0) > 0;

  /*
   * A template that cannot take bookings is never "locked" — there is
   * nothing to upgrade to, so no upsell should be shown.
   */
  const supportsBookings = caps.hasBookings;

  const bookingAvailable = supportsBookings && (entitled || hasExisting);

  const bookingLocked = supportsBookings && !bookingAvailable;

  return {
    /* Orders follow the template alone and are never paywalled. */
    hasOrders: caps.hasOrders,

    supportsBookings,
    bookingAvailable,
    bookingLocked,

    /* "plan" is the only reason we ever ask a tenant to upgrade. */
    lockReason: bookingLocked ? "plan" : null,

    isService: caps.isService,

    planSlug: normalizedPlan,
    bookingPlanSlug: BOOKINGS_PLAN_SLUG,
  };
}

/**
 * Copy for the upgrade state. Kept beside the decision so the page can
 * never word the upsell inconsistently with the rule that produced it,
 * and so it is assertable without rendering anything.
 *
 * @param {object} access — a getRecordAccess() result.
 * @returns {{ title: string, body: string, cta: string }|null} null when the
 *   tenant is not locked, so the caller can render nothing.
 */
export function describeBookingLock(access) {
  if (!access?.bookingLocked) return null;

  if (access.isService) {
    return {
      title: "Upgrade to receive appointments",
      body: "Appointments are included in the Growth plan. Existing appointments stay here — upgrade to start taking new ones.",
      cta: "Upgrade to Growth",
    };
  }

  return {
    title: "Upgrade your plan to get bookings from customers",
    body: "Bookings & appointments are included in the Growth plan, so customers can reserve tables and book slots from your storefront. Orders and deliveries are unaffected.",
    cta: "Upgrade to Growth",
  };
}
