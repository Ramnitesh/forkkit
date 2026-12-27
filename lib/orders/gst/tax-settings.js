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
 *     paymentTermsDays: null,      // days after issue an invoice falls due; null = no due date
 *     logoUrl, accentColor: "#1d4ed8",
 *     showOnStorefront: false,     // legal name, address, GSTIN and licences in the storefront footer
 *     showUpiQr: false,            // UPI QR on the printed invoice (uses the UPI ID of Settings, Payments)
 *     bank: { accountName, accountNumber, ifsc, bankName, branch },
 *     defaultPrintFormat: "auto"   // auto | thermal | a4 | page, see lib/printing/print-format.js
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

export const PRINT_FORMATS = ["auto", "thermal", "a4", "page"];

const hexColor = (value) => {
  const color = text(value, 7).toLowerCase();

  return /^#[0-9a-f]{6}$/.test(color) ? color : "";
};

const termsDays = (value) => {
  if (value === null || value === undefined || value === "") return null;

  const days = Math.floor(Number(value));

  return Number.isFinite(days) && days >= 0 && days <= 365 ? days : null;
};

const bankDetails = (value) => {
  const bank = value && typeof value === "object" ? value : {};

  return {
    accountName: text(bank.accountName, 80),
    accountNumber: text(bank.accountNumber, 24).replace(/[^0-9A-Za-z]/g, ""),
    ifsc: text(bank.ifsc, 11).toUpperCase().replace(/[^A-Z0-9]/g, ""),
    bankName: text(bank.bankName, 60),
    branch: text(bank.branch, 60),
  };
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
  paymentTermsDays: null,
  logoUrl: "",
  accentColor: "",
  showOnStorefront: false,
  showUpiQr: false,
  bank: bankDetails(null),
  defaultPrintFormat: "auto",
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
    paymentTermsDays: termsDays(source.paymentTermsDays),
    logoUrl: imageUrl(source.logoUrl),
    accentColor: hexColor(source.accentColor),
    showOnStorefront: source.showOnStorefront === true,
    showUpiQr: source.showUpiQr === true,
    bank: bankDetails(source.bank),
    defaultPrintFormat: PRINT_FORMATS.includes(source.defaultPrintFormat) ? source.defaultPrintFormat : "auto",
  };
}

/** Field-level problems for a save; empty object means valid. */
export function validateTaxSettings(settings) {
  const errors = {};

  if (settings.bank.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(settings.bank.ifsc)) errors.ifsc = "IFSC has 11 characters, like HDFC0001234";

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
    logoUrl: settings.logoUrl,
    accentColor: settings.accentColor,
    showUpiQr: settings.showUpiQr,
    bank: settings.bank,
  };
}
