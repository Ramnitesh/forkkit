/*
 * Phone numbers are the primary key for a customer identity.
 *
 * One person, one phone, per tenant — `customers` has a unique index on
 * ("tenantId", phone). That only works if every code path that writes or
 * compares a number agrees on what the canonical form is. It did not:
 *
 *   - storefront checkout / booking sent the raw typed string into
 *     `orders.customer->>'phone'`
 *   - `ensureCustomerRecord` stripped non-digits before writing
 *     `customers.phone`
 *   - the business dashboard trimmed but did not strip
 *     (app/api/(private)/business/orders/route.js)
 *
 * So `+91 98765 43210` and `9876543210` could be the same person's order and
 * two different customers rows, and the order would sit in history belonging
 * to nobody. Anything that stores or matches a phone goes through here.
 */

/**
 * Canonical form of an Indian mobile number: exactly 10 digits, no country
 * code, no leading zero, no separators.
 *
 * Deliberately conservative, and deliberately willing to fail. A 10-digit
 * input is returned untouched, because `91` is a legal *interior* pair of an
 * Indian mobile number and a blind "strip the country code" would corrupt
 * those. Only the three shapes a real user actually produces are repaired:
 *
 *   "9876543210"          → "9876543210"
 *   "+91 98765 43210"     → "9876543210"   (12 digits, leading 91)
 *   "0091 98765 43210"    → "9876543210"   (15 digits, leading 00)
 *   "098765 43210"        → "9876543210"   (11 digits, leading 0)
 *
 * Anything else returns "". Notably an 11-digit number that does not start
 * with 0 is NOT guessed at — truncating it would invent a number that
 * belongs to somebody else, and a wrong-but-valid identity is far worse
 * than a rejected one.
 *
 * Returns "" when the input cannot be read as a 10-digit number — callers
 * decide whether that is a validation error or just "no phone supplied".
 */
export function normalizePhone(input) {
  let digits = String(input ?? "").replace(/\D/g, "");

  if (!digits) {
    return "";
  }

  /* International dialling prefix, e.g. "0091 98765 43210". */
  if (digits.length > 12 && digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  /* Country code, e.g. "+91 98765 43210" → 12 digits. */
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  }

  /* National trunk prefix, e.g. "098765 43210" → 11 digits. */
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  return digits.length === 10 ? digits : "";
}

/** True when `input` normalizes to a usable 10-digit number. */
export function isValidPhone(input) {
  return normalizePhone(input) !== "";
}
