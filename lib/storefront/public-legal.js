/*
 * The registration details a storefront footer shows, taken from the
 * business's tax settings. Only these fields leave the server: bank details,
 * signatory, notes and the rest of the tax profile stay private.
 */

/** Public legal block, or null when the business has not chosen to show it or has nothing to show. */
export function publicLegalInfo(taxSettings) {
  const settings = taxSettings && typeof taxSettings === "object" ? taxSettings : {};
  if (settings.showOnStorefront !== true) return null;

  const gstin = settings.gstRegistered ? String(settings.gstin || "") : "";
  const legalName = String(settings.legalName || "");
  const registeredAddress = String(settings.registeredAddress || "");
  const licences = (Array.isArray(settings.licences) ? settings.licences : [])
    .filter((item) => item?.label && item?.number)
    .map((item) => ({ label: String(item.label), number: String(item.number) }));

  if (!gstin && !licences.length && !(legalName && registeredAddress)) return null;

  return { gstin, legalName, registeredAddress, licences };
}

/** A tenant row with `taxSettings` replaced by the public `legalInfo`. */
export function withPublicLegalInfo(tenant) {
  if (!tenant) return tenant;

  const { taxSettings, ...rest } = tenant;

  return { ...rest, legalInfo: publicLegalInfo(taxSettings) };
}
