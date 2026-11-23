/*
 * Phone numbers are the primary key for a customer identity.
 *
 * One person, one phone, per tenant - `customers` has a unique index on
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

import { parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * Return a valid E.164 number. National-format input uses the supplied
 * country (India remains the compatibility default for older callers).
 */
export function normalizePhone(input, defaultCountry = "IN") {
  const value = String(input ?? "").trim();

  if (!value) return "";

  const parsed = parsePhoneNumberFromString(value, defaultCountry);

  return parsed?.isValid() ? parsed.number : "";
}

/**
 * Canonical E.164 value plus legacy database forms used before country codes
 * were stored. This lets reads continue to find existing Indian records.
 */
export function phoneLookupValues(input, defaultCountry = "IN") {
  const normalized = normalizePhone(input, defaultCountry);

  if (!normalized) return [];

  const parsed = parsePhoneNumberFromString(normalized);
  const values = [normalized];

  if (parsed?.country === "IN") values.push(parsed.nationalNumber);

  return [...new Set(values)];
}

/** Digit-only variants used to match historical phone snapshots in JSON. */
export function phoneLookupDigits(input, defaultCountry = "IN") {
  return phoneLookupValues(input, defaultCountry).map((value) =>
    value.replace(/\D/g, ""),
  );
}

/** True when `input` is a valid number for the supplied/default country. */
export function isValidPhone(input, defaultCountry = "IN") {
  return normalizePhone(input, defaultCountry) !== "";
}

/**
 * E.164 digits for a wa.me link, without the leading `+`.
 *
 * Stored numbers are inconsistent: some are national (`9876543210`), some
 * already carry `91` or `+91`. wa.me needs a country code, so missing ones
 * default to India (91) instead of opening an empty/incorrect chat.
 */
export function whatsappNumber(input, defaultCountry = "IN") {
  const normalized = normalizePhone(input, defaultCountry);

  if (normalized) return normalized.replace(/^\+/, "");

  /* Raw fallback for legacy values libphonenumber cannot parse. */
  const digits = String(input ?? "").replace(/\D/g, "");

  if (!digits) return "";
  if (digits.length === 10 && defaultCountry === "IN") return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;

  return digits;
}

/** Build a wa.me deep link with a prefilled message. */
export function buildWhatsAppUrl(input, message, defaultCountry = "IN") {
  const number = whatsappNumber(input, defaultCountry);

  return number
    ? `https://wa.me/${number}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function openExternalUrl(href) {
  if (typeof window === "undefined" || !href) return false;

  const url = new URL(href, window.location.origin).href;
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  return true;
}
