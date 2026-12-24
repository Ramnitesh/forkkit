/*
 * A business's tax profile, stored on `tenants.taxSettings` (jsonb).
 *
 *   {
 *     gstRegistered: true,
 *     composition: false,          // composition scheme: Bill of Supply only
 *     gstin: "27AAPFU0939F1ZV",
 *     legalName, pan, stateCode: "27",
 *     registeredAddress,
 *     licences: [{ label: "FSSAI", number: "..." }],
 *     defaultGstRate: 18,
 *     pricesIncludeTax: false,
 *     defaultDocType: "tax_invoice",
 *     invoicePrefix: "",           // optional, replaces INV/BOS/RCP
 *     footerNote, termsNote, signatoryName,
 *     signatureUrl, stampUrl       // images of the business's own store (Cloudinary)
 *   }
 *
 * A tenant with no profile (or gstRegistered=false) issues plain Receipts,
 * exactly as before.
 */

import { normalizeGstRate } from "./gst-calc.js";
import { gstinPan, gstinStateCode, isValidGstin, normalizeGstin } from "./gstin.js";
import { isDocType } from "./doc-type.js";
import { isStateCode } from "./state-codes.js";

const text = (value, max = 200) => String(value ?? "").trim().slice(0, max);

/** An https image address, or "" (the route also checks it belongs to the store). */
const imageUrl = (value) => {
  const url = text(value, 500);

  return /^https:\/\/[^\s]+$/.test(url) ? url : "";
};

export const DEFAULT_TAX_SETTINGS = Object.freeze({
  gstRegistered: false,
  composition: false,
  gstin: "",
  legalName: "",
  pan: "",
  stateCode: "",
  registeredAddress: "",
  licences: [],
  defaultGstRate: 0,
  pricesIncludeTax: false,
  defaultDocType: "tax_invoice",
  invoicePrefix: "",
  footerNote: "",
  termsNote: "",
  signatoryName: "",
  signatureUrl: "",
  stampUrl: "",
});

/** Clamp stored/requested input to the canonical shape (never throws). */
export function normalizeTaxSettings(input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const gstin = normalizeGstin(source.gstin);
  const stateCode = isStateCode(source.stateCode)
    ? String(source.stateCode)
    : gstinStateCode(gstin);

  return {
    gstRegistered: source.gstRegistered === true,
    composition: source.composition === true,
    gstin,
    legalName: text(source.legalName),
    pan: text(source.pan || gstinPan(gstin), 10).toUpperCase(),
    stateCode,
    registeredAddress: text(source.registeredAddress, 400),
    licences: (Array.isArray(source.licences) ? source.licences : [])
      .map((item) => ({ label: text(item?.label, 40), number: text(item?.number, 40) }))
      .filter((item) => item.label && item.number)
      .slice(0, 6),
    defaultGstRate: normalizeGstRate(source.defaultGstRate, 0),
    pricesIncludeTax: source.pricesIncludeTax === true,
    defaultDocType:
      isDocType(source.defaultDocType) && source.defaultDocType !== "credit_note"
        ? source.defaultDocType
        : "tax_invoice",
    invoicePrefix: text(source.invoicePrefix, 4).toUpperCase().replace(/[^A-Z0-9]/g, ""),
    footerNote: text(source.footerNote, 300),
    termsNote: text(source.termsNote, 600),
    signatoryName: text(source.signatoryName, 80),
    signatureUrl: imageUrl(source.signatureUrl),
    stampUrl: imageUrl(source.stampUrl),
  };
}

/** Field-level problems for a save; empty object means valid. */
export function validateTaxSettings(settings) {
  const errors = {};

  if (!settings.gstRegistered) return errors;

  if (!settings.composition || settings.gstin) {
    if (!settings.gstin) errors.gstin = "Enter your GSTIN";
    else if (!isValidGstin(settings.gstin)) errors.gstin = "This GSTIN is not valid";
  }

  if (!settings.stateCode) errors.stateCode = "Choose the state you are registered in";
  if (!settings.legalName) errors.legalName = "Enter your legal / trade name";

  return errors;
}

/** The seller block snapshotted onto every invoice. */
export function sellerSnapshot(tenant, settings) {
  return {
    name: settings.legalName || tenant?.name || "",
    tradeName: tenant?.name || "",
    gstin: settings.gstRegistered ? settings.gstin : "",
    pan: settings.pan,
    stateCode: settings.stateCode,
    address: settings.registeredAddress || tenant?.address || "",
    phone: tenant?.phone || "",
    licences: settings.licences,
    signatoryName: settings.signatoryName,
    signatureUrl: settings.signatureUrl,
    stampUrl: settings.stampUrl,
    footerNote: settings.footerNote,
    termsNote: settings.termsNote,
  };
}
