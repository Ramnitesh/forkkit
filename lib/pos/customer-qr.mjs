/*
 * The customer QR profile: a code a customer shows at the counter so the POS
 * can pick them without typing a phone number. It is the `customerQr` feature
 * (lib/business/modules.js); callers check the tenant's modules.
 */
const PREFIX = "indocia-customer:";

/** The text a customer's QR carries. */
export function buildCustomerQrCode(customerId) {
  const id = String(customerId ?? "").trim();

  return id ? `${PREFIX}${id}` : "";
}

/** The customer id inside a scanned or typed code, or "" when it is not one. */
export function parseCustomerQrCode(value) {
  const text = String(value ?? "").trim();

  if (!text.toLowerCase().startsWith(PREFIX)) return "";

  const id = text.slice(PREFIX.length).trim();

  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : "";
}
