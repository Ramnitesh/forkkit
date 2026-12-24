import { isStateCode } from "./state-codes.js";

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function normalizeGstin(value) {
  return String(value || "").replace(/\s+/g, "").toUpperCase();
}

function checkChar(body) {
  let sum = 0;

  for (let i = 0; i < 14; i++) {
    const code = CHARS.indexOf(body[i]);
    const product = code * (i % 2 === 0 ? 1 : 2);

    sum += Math.floor(product / 36) + (product % 36);
  }

  return CHARS[(36 - (sum % 36)) % 36];
}

/** Format, state code and check-character validation. */
export function isValidGstin(value) {
  const gstin = normalizeGstin(value);

  return (
    SHAPE.test(gstin) &&
    isStateCode(gstin.slice(0, 2)) &&
    checkChar(gstin) === gstin[14]
  );
}

export function gstinStateCode(value) {
  const gstin = normalizeGstin(value);

  return SHAPE.test(gstin) ? gstin.slice(0, 2) : "";
}

export function gstinPan(value) {
  const gstin = normalizeGstin(value);

  return SHAPE.test(gstin) ? gstin.slice(2, 12) : "";
}

/** Build a valid GSTIN from its first 14 characters (tests, fixtures). */
export function withCheckChar(first14) {
  return `${first14}${checkChar(first14)}`;
}
