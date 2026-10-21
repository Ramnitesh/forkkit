/*
 * Site-wide support contact details.
 *
 * The WhatsApp number is configurable so support can be pointed at a new
 * number without a code change:
 *   NEXT_PUBLIC_SUPPORT_WHATSAPP=918769886969
 * Digits only, country code included, no "+" and no spaces.
 */

const SUPPORT_WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "918769886969";

export const SUPPORT_WHATSAPP_MESSAGE = "Hi Indocia, I need help with my storefront.";

/*
 * wa.me deep link with a prefilled first message so the chat opens with
 * context instead of a blank composer.
 */
export function supportWhatsappUrl(message = SUPPORT_WHATSAPP_MESSAGE) {
  const text = message ? `?text=${encodeURIComponent(message)}` : "";

  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}${text}`;
}
