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
import { estimateDiscount } from "../growth/membership-scope.js";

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

/* The chosen service as a one-line bill. */
const serviceLines = (service, servicePrice) => [
  {
    id: service.id || service.productId,
    name: service.name || service.title || "",
    qty: 1,
    unitPrice: Number(servicePrice || 0),
  },
];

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

  if (!(Number(servicePrice || 0) > 0) || !selectedService) {
    return "Choose a service to use your membership";
  }

  const covered = myMembership.coveredProductIds;
  const id = String(selectedService.id || selectedService.productId || "");

  if (Array.isArray(covered) && !covered.includes(id)) {
    const name = String(selectedService.name || selectedService.title || "This service").trim();
    return `${name} isn't covered by your plan`;
  }

  return estimateDiscount(serviceLines(selectedService, servicePrice), myMembership).reason;
}

/**
 * Display-only estimate; the server recomputes it at booking time with the
 * same rules (lib/growth/membership-scope.js).
 */
export function estimateMembershipDiscount(
  myMembership,
  servicePrice,
  selectedService,
  blocker,
) {
  if (!myMembership || !selectedService || blocker) return 0;

  return estimateDiscount(serviceLines(selectedService, servicePrice), myMembership).discount;
}
