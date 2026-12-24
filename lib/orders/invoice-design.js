/*
 * How an invoice looks and how the customer pays is read from the business's
 * CURRENT settings every time it is shown, not from the snapshot taken when it
 * was issued. The snapshot keeps the legal facts (name, GSTIN, address,
 * numbers); a new logo, a changed bank account or a UPI ID added later should
 * reach bills that are still waiting to be paid.
 */
import { resolvePaymentSettings } from "../payments/payment-settings.js";
import { normalizeTaxSettings } from "./gst/tax-settings.js";

/** The display fields of the tax settings, with the business UPI ID from its payment settings. */
export function currentDesign(taxSettings, paymentSettings) {
  const settings = normalizeTaxSettings(taxSettings);
  const upi = resolvePaymentSettings({ paymentSettings }).upi;

  return {
    logoUrl: settings.logoUrl,
    accentColor: settings.accentColor,
    upiId: upi.id || "",
    upiName: upi.name || "",
    showUpiQr: settings.showUpiQr,
    bank: settings.bank,
  };
}

/** The invoice's seller block with the current display fields laid over it. */
export function sellerWithDesign(seller, taxSettings, paymentSettings) {
  return { ...(seller || {}), ...currentDesign(taxSettings, paymentSettings) };
}
