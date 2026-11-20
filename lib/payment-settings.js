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
 *     cod: { enabled, note },
 *     invoiceMessage: string
 *   }
 *
 *   - cod.enabled:      offer "Cash on delivery" at checkout.
 *   - cod.note:         short line shown above the COD option at checkout.
 *   - invoiceMessage:   WhatsApp message template used when sending an invoice
 *                       from POS. Supports {customerName}, {invoiceNumber},
 *                       {total}, {invoiceLink}.
 *
 * Everything is optional; an absent/legacy value resolves to the defaults.
 */

export const DEFAULT_INVOICE_WHATSAPP_MESSAGE =
  "Hi {customerName}, thank you for your payment! Here is your invoice {invoiceNumber} for {total}: {invoiceLink}";

export const DEFAULT_PAYMENT_SETTINGS = {
  cod: { enabled: false, note: "" },
  invoiceMessage: DEFAULT_INVOICE_WHATSAPP_MESSAGE,
};

const MAX_NOTE = 240;
const MAX_INVOICE_MESSAGE = 2000;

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

  const invoiceMessage = String(
    raw.invoiceMessage ?? raw.whatsappInvoiceMessage ?? "",
  ).slice(0, MAX_INVOICE_MESSAGE);

  return {
    cod: { enabled, note },
    invoiceMessage: invoiceMessage.trim()
      ? invoiceMessage
      : DEFAULT_INVOICE_WHATSAPP_MESSAGE,
  };
}

/** Resolve the effective payment settings for a tenant row/object. */
export function resolvePaymentSettings(tenant) {
  return normalizePaymentSettings(tenant?.paymentSettings);
}

/** Whether this tenant offers Cash on Delivery at checkout. */
export function isCodEnabled(tenant) {
  return resolvePaymentSettings(tenant).cod.enabled;
}

export function formatInvoiceWhatsAppMessage(template, vars = {}) {
  const values = {
    customerName: vars.customerName || "Customer",
    invoiceNumber: vars.invoiceNumber || "Invoice",
    total: vars.total || "",
    invoiceLink: vars.invoiceLink || vars.link || "",
  };

  let message = String(template || DEFAULT_INVOICE_WHATSAPP_MESSAGE);

  message = message
    .replace(/\{customerName\}|\{name\}/g, values.customerName)
    .replace(/\{invoiceNumber\}|\{invoice\}/g, values.invoiceNumber)
    .replace(/\{total\}|\{amount\}/g, values.total)
    .replace(/\{invoiceLink\}|\{link\}|\{url\}/g, values.invoiceLink);

  if (values.invoiceLink && !message.includes(values.invoiceLink)) {
    message = `${message}\n${values.invoiceLink}`;
  }

  return message.trim();
}
