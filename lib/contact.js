/*
 * Site-wide support contact details.
 *
 * Change these values here when the public support contact changes.
 * Keeping them in source control (rather than .env) ensures every page
 * renders the same contact detail in every deployment.
 */

export const SUPPORT_WHATSAPP_NUMBER = "918769886969";
export const SUPPORT_EMAIL = "support@indocia.in";
export const LEGAL_CONTACT_EMAIL = "hello@hexatech.dev";

export const SUPPORT_WHATSAPP_MESSAGE =
  "Hi Indocia, I need help with my storefront.";

/*
 * wa.me deep link with a prefilled first message so the chat opens with
 * context instead of a blank composer.
 */
export function supportWhatsappUrl(message = SUPPORT_WHATSAPP_MESSAGE) {
  const text = message ? `?text=${encodeURIComponent(message)}` : "";

  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}${text}`;
}

export function supportEmailUrl(subject = "") {
  return `mailto:${SUPPORT_EMAIL}${
    subject ? `?subject=${encodeURIComponent(subject)}` : ""
  }`;
}
