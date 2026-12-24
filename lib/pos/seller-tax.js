/*
 * The seller's GSTIN, PAN and licences for a bill printed before the sale is
 * completed (the order has no invoice yet, so no seller snapshot). Read from
 * the tax settings every signed-in team member can fetch, and kept for a
 * minute so a busy counter does not fetch it for every bill.
 */

const KEEP_MS = 60_000;
const WAIT_MS = 1500;

let cached = null;
let settingsCache = null;

/** Seller block in the same shape as an invoice's `seller`, or null (printing goes on without it). */
export function sellerFromTaxSettings(settings) {
  if (!settings) return null;

  const gstin = settings.gstRegistered ? settings.gstin : "";

  if (!gstin && !settings.pan && !(settings.licences || []).length) return null;

  return { gstin, pan: settings.pan, licences: settings.licences || [] };
}

/** The tax settings, fetched at most once a minute; null when they cannot be had in time. */
function loadTaxSettings() {
  if (typeof window === "undefined") return Promise.resolve(null);

  if (settingsCache && Date.now() - settingsCache.at < KEEP_MS) return settingsCache.promise;

  const lookup = fetch("/api/business/tax-settings", {
    headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}` },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((payload) => payload?.settings || null)
    .catch(() => null);

  /* Never hold up a print for long: without the settings the bill still prints. */
  const promise = Promise.race([lookup, new Promise((resolve) => setTimeout(() => resolve(null), WAIT_MS))]);

  settingsCache = { at: Date.now(), promise };

  return promise;
}

export function loadSellerTax() {
  if (cached && Date.now() - cached.at < KEEP_MS) return cached.promise;

  const promise = loadTaxSettings().then(sellerFromTaxSettings);

  cached = { at: Date.now(), promise };

  return promise;
}

/** Forget the saved copy, so a changed setting applies to the next print. */
export function resetTaxSettingsCache() {
  cached = null;
  settingsCache = null;
}

/** What the Print and Invoice buttons do: auto, thermal, a4 or page (auto when unknown). */
export async function loadPrintFormat() {
  const settings = await loadTaxSettings();

  return ["thermal", "a4", "page"].includes(settings?.defaultPrintFormat) ? settings.defaultPrintFormat : "auto";
}
