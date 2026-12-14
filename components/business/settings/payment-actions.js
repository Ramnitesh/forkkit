import { resolvePaymentSettings, isValidUpiId } from "@/lib/payments/payment-settings";
import { resolveWhatsappSettings } from "@/lib/messaging/whatsapp-settings";

/* Payment, WhatsApp, enquiry and after-order settings. */
export function createPaymentActions({ t, setT, setBusinessField }) {
  /*
   * Checkout payment preferences. Resolved through the same helper the
   * storefront uses, so an unset value reads as "COD off" on both sides and
   * this form never promises an option checkout would refuse.
   */
  const paymentSettings = resolvePaymentSettings(t || {});

  /*
   * Order Now payment is only offered on the store's own UPI rail. It cannot be
   * switched on until UPI is enabled with a usable ID.
   */
  const upiReadyForPayment =
    paymentSettings.upi.enabled && isValidUpiId(paymentSettings.upi.id);

  const upiIdMissing =
    paymentSettings.upi.enabled && !String(paymentSettings.upi.id || "").trim();

  const upiIdInvalid =
    paymentSettings.upi.enabled &&
    !upiIdMissing &&
    !isValidUpiId(paymentSettings.upi.id);

  /*
   * All payment switches go through one functional updater. Two changes made in
   * the same tick (turning UPI off and with it Order Now payment) must compose
   * against the latest state, not overwrite each other with a stale snapshot.
   */
  const patchPaymentSettings = (patcher) =>
    setT((prev) => ({
      ...(prev || {}),
      paymentSettings: {
        ...(prev?.paymentSettings || {}),
        ...patcher(resolvePaymentSettings(prev || {})),
      },
    }));

  const setCod = (patch) =>
    patchPaymentSettings((settings) => ({
      ...settings,
      cod: { ...settings.cod, ...patch },
    }));

  const setUpi = (patch) =>
    patchPaymentSettings((settings) => ({
      ...settings,
      upi: { ...settings.upi, ...patch },
    }));

  const setOnline = (patch) =>
    patchPaymentSettings((settings) => ({
      ...settings,
      online: { ...settings.online, ...patch },
    }));

  const setInvoiceMessage = (invoiceMessage) =>
    patchPaymentSettings((settings) => ({ ...settings, invoiceMessage }));

  /*
   * Cart WhatsApp options, resolved through the same helper the storefront
   * uses so a store that never opened this setting sees the documented
   * defaults (enquiry off, auto-redirect on) here and in the cart.
   */
  const whatsappSettings = resolveWhatsappSettings(t || {});

  const setWhatsappSettings = (patch) =>
    setBusinessField("whatsappSettings", {
      ...whatsappSettings,
      ...patch,
    });

  const setEnquirySettings = (patch) =>
    setWhatsappSettings({
      enquiry: { ...whatsappSettings.enquiry, ...patch },
    });

  const setAfterOrderSettings = (patch) =>
    setWhatsappSettings({
      afterOrder: { ...whatsappSettings.afterOrder, ...patch },
    });

  return {
    paymentSettings,
    upiReadyForPayment,
    upiIdMissing,
    upiIdInvalid,
    setCod,
    setUpi,
    setOnline,
    setInvoiceMessage,
    whatsappSettings,
    setEnquirySettings,
    setAfterOrderSettings,
  };
}
