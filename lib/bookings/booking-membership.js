/**
 * Shared rules for the storefront booking page's membership discount.
 *
 * Extracted from `components/slug/pages/booking-page.jsx` so the display
 * logic can be reasoned about (and regression-tested) without mounting the
 * whole page.
 *
 * The server is authoritative - see `applyMembershipDiscount` /
 * `computeScopedMembershipDiscount` in lib/growth/membership.js. Every blocker
 * below mirrors a real guard there, so the page can explain itself instead
 * of hiding the toggle and leaving the customer guessing.
 */

import { parsePhoneNumberFromString } from "libphonenumber-js";
import { normalizePhone } from "../core/phone.js";

/**
 * E.164 form of a phone number, as stored on customers.phone.
 *
 * Delegates to lib/core/phone.js. There used to be a second, digits-only
 * `normalizePhone` defined here - so "the phone" meant one thing to this
 * module and another to checkout, which is exactly how a phone typed as
 * "+91 87698 86969" and the same phone as "8769886969" ended up as two
 * customers. One definition now.
 *
 * Both `isCustomerLinked` and `maskPhone` treat an invalid number as empty.
 */
export { normalizePhone };

/**
 * Is the stored customer link still usable for this booking?
 *
 * /api/booking resolves the membership by the *submitted phone*
 * (ensureCustomerRecord → applyMembershipDiscount) and only the wallet
 * needs the JWT. So the link only counts while the form phone still matches
 * the linked account - clearing or replacing the number drops it.
 *
 * @param {object|null} customerAuth - `{ customer: { phone } }` or null.
 * @param {string} phone - the phone currently typed in the form.
 */
export function isCustomerLinked(customerAuth, phone) {
  const linked = normalizePhone(customerAuth?.customer?.phone);

  return Boolean(linked) && normalizePhone(phone) === linked;
}

/** Mask a phone for display: "8888888881" → "88•••••81". */
export function maskPhone(value) {
  const clean = normalizePhone(value);

  if (!clean) return "";

  const national =
    parsePhoneNumberFromString(clean)?.nationalNumber ||
    clean.replace(/\D/g, "");

  if (national.length <= 4) return "•".repeat(national.length);

  return `${national.slice(0, 2)}${"•".repeat(national.length - 4)}${national.slice(-2)}`;
}

/**
 * Why the membership discount can't be used right now, or `""` when it can.
 *
 * @param {object|null} myMembership - the `myMembership` payload from
 *   GET /api/tenant/:slug/membership (null when not a member).
 * @param {number} servicePrice - price of the selected service (0 when none).
 * @param {object|null} selectedService - the chosen service, for scope checks.
 */
export function getMembershipBlocker(
  myMembership,
  servicePrice,
  selectedService,
) {
  if (!myMembership) return "";

  const price = Number(servicePrice || 0);

  if (!(price > 0)) {
    return "Choose a service to use your membership";
  }

  if (Number(myMembership.remaining || 0) <= 0) {
    return "Your membership balance is fully used";
  }

  /*
   * `usesRemaining` is null when the plan has no visit cap, which means
   * unlimited - not exhausted.
   */
  const usesRemaining = myMembership.usesRemaining;

  if (usesRemaining !== null && usesRemaining !== undefined) {
    if (Number(usesRemaining) <= 0) {
      return "You've used all the visits on your plan";
    }
  }

  /*
   * Plans can be scoped to specific products/categories. The server only
   * discounts in-scope lines, so flag it up front rather than promising a
   * discount that never lands.
   */
  const applicable = Array.isArray(myMembership.applicableNames)
    ? myMembership.applicableNames
    : [];

  if (applicable.length > 0) {
    const serviceName = String(
      selectedService?.name || selectedService?.title || "",
    ).trim();

    if (serviceName && !applicable.includes(serviceName)) {
      return `${serviceName} isn't covered by your plan`;
    }
  }

  return "";
}

/**
 * Display-only estimate of the membership discount: the plan percentage of
 * the service price, capped by the member's remaining balance. The server
 * recomputes this authoritatively at booking time.
 */
export function estimateMembershipDiscount(
  myMembership,
  servicePrice,
  selectedService,
  blocker,
) {
  if (!myMembership || !selectedService || blocker) return 0;

  return Math.min(
    Math.round(
      (Number(myMembership.discountPercent || 0) / 100) *
        Number(servicePrice || 0),
    ),
    Number(myMembership.remaining || 0),
  );
}
