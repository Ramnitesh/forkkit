/*
 * The seller's GSTIN, PAN and licences for a bill printed before the sale is
 * completed (the order has no invoice yet, so no seller snapshot). Read from
 * the tax settings every signed-in team member can fetch, and kept for a
 * minute so a busy counter does not fetch it for every bill.
 */

const KEEP_MS = 60_000;
const WAIT_MS = 1500;

let cached = null;

/** Seller block in the same shape as an invoice's `seller`, or null (printing goes on without it). */
export function sellerFromTaxSettings(settings) {
  if (!settings) return null;

  const gstin = settings.gstRegistered ? settings.gstin : "";

  if (!gstin && !settings.pan && !(settings.licences || []).length) return null;

  return { gstin, pan: settings.pan, licences: settings.licences || [] };
}

export function loadSellerTax() {
  if (typeof window === "undefined") return Promise.resolve(null);

  if (cached && Date.now() - cached.at < KEEP_MS) return cached.promise;

  const lookup = fetch("/api/business/tax-settings", {
    headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}` },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((payload) => sellerFromTaxSettings(payload?.settings))
    .catch(() => null);

  /* Never hold up a print for long: without the seller block the bill still prints. */
  const promise = Promise.race([lookup, new Promise((resolve) => setTimeout(() => resolve(null), WAIT_MS))]);

  cached = { at: Date.now(), promise };

  return promise;
}
