/*
 * Per-tenant WhatsApp behaviour at storefront checkout.
 *
 * Stored on `tenants.whatsappSettings` (jsonb) and resolved through the same
 * helper on both sides: the business settings form, the cart page and the
 * checkout API. An absent/legacy value keeps the enquiry feature off, but
 * auto-opening WhatsApp after an order is on by default:
 *
 *   {
 *     enquiry: {
 *       enabled: false,   // show "Enquiry on WhatsApp" in the cart
 *       message: string,  // prefilled customisation enquiry
 *     },
 *     afterOrder: {
 *       redirectToWhatsApp: true, // auto-open WhatsApp after an order
 *     },
 *   }
 *
 * An explicit `false` is always respected; only a missing value falls back to
 * the default. The enquiry only opens a chat: it must never create an order,
 * clear the cart or require a verified session. Order creation stays with the
 * existing checkout flow; `redirectToWhatsApp` only decides whether that flow
 * also opens WhatsApp after the order has been recorded.
 *
 * Enquiry message placeholders:
 *   {storeName}, {items}, {total}, {name}, {phone}, {notes}, {mode}.
 */

export const DEFAULT_ENQUIRY_WHATSAPP_MESSAGE =
  "Hi {storeName}, I'd like to enquire about customising these items:\n\n{items}\n\nTotal: {total}";

export const DEFAULT_WHATSAPP_SETTINGS = {
  enquiry: {
    enabled: false,
    message: DEFAULT_ENQUIRY_WHATSAPP_MESSAGE,
  },
  afterOrder: {
    redirectToWhatsApp: true,
  },
};

const MAX_MESSAGE = 2000;

/** Clamp an arbitrary stored/requested value into the canonical shape. */
export function normalizeWhatsappSettings(value) {
  const raw =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  const enquiryRaw =
    raw.enquiry && typeof raw.enquiry === "object" && !Array.isArray(raw.enquiry)
      ? raw.enquiry
      : {};

  const afterOrderRaw =
    raw.afterOrder &&
    typeof raw.afterOrder === "object" &&
    !Array.isArray(raw.afterOrder)
      ? raw.afterOrder
      : {};

  const message = String(
    enquiryRaw.message ?? raw.enquiryMessage ?? "",
  ).slice(0, MAX_MESSAGE);

  /* Legacy rows have no `whatsappSettings` at all (or no `afterOrder` key).
   * They get the default-on behaviour; a stored `false` keeps it off. */
  const redirectToWhatsApp =
    typeof afterOrderRaw.redirectToWhatsApp === "boolean"
      ? afterOrderRaw.redirectToWhatsApp
      : DEFAULT_WHATSAPP_SETTINGS.afterOrder.redirectToWhatsApp;

  return {
    enquiry: {
      enabled: enquiryRaw.enabled === true,
      message: message.trim()
        ? message
        : DEFAULT_ENQUIRY_WHATSAPP_MESSAGE,
    },
    afterOrder: {
      redirectToWhatsApp,
    },
  };
}

/** Resolve the effective WhatsApp checkout settings for a tenant row/object. */
export function resolveWhatsappSettings(tenant) {
  return normalizeWhatsappSettings(tenant?.whatsappSettings);
}

/**
 * Render the business's enquiry template with the cart's details. Unknown
 * placeholders are left alone so a business can type braces in their message.
 */
export function formatEnquiryWhatsAppMessage(template, vars = {}) {
  const values = {
    storeName: vars.storeName || "your store",
    items: vars.items || "",
    total: vars.total || "",
    name: vars.name || "",
    phone: vars.phone || "",
    notes: vars.notes || "",
    mode: vars.mode || "",
  };

  return String(template || DEFAULT_ENQUIRY_WHATSAPP_MESSAGE)
    .replace(/\{storeName\}|\{store\}/g, values.storeName)
    .replace(/\{items\}|\{cart\}/g, values.items)
    .replace(/\{total\}|\{amount\}/g, values.total)
    .replace(/\{name\}|\{customerName\}/g, values.name)
    .replace(/\{phone\}/g, values.phone)
    .replace(/\{notes\}|\{message\}/g, values.notes)
    .replace(/\{mode\}/g, values.mode)
    .trim();
}
