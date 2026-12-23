export const SERVICE_TEMPLATES = ["salon", "spa", "pet_grooming", "clinic"];

export function isServiceTemplate(template) {
  return SERVICE_TEMPLATES.includes(String(template || "").toLowerCase());
}

/**
 * Coerce a stored product "type" value to the value set of the given
 * label kind (`"diet"` -> veg/nonveg, `"gender"` -> men/women/unisex).
 *
 * A value written under an older kind (or by a seed/CSV import) falls
 * back neutrally: gender has no "half" default, so anything unknown -
 * including legacy `veg` rows - reads as `unisex`, while diet keeps its
 * long-standing `veg` fallback. Accepts the `non-veg` / `non veg` spellings
 * that appear in seed data.
 */
export function normalizeProductValue(value, kind) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "-");

  if (kind === "gender") {
    return ["men", "women", "unisex"].includes(normalized)
      ? normalized
      : "unisex";
  }

  if (normalized === "non-veg") return "nonveg";

  return ["veg", "nonveg"].includes(normalized) ? normalized : "veg";
}

/**
 * Template-scoped normalisation, used where only the storefront
 * template is known (starter catalogs). Display and write paths prefer
 * normalizeProductValue with the tenant's resolved label kind.
 */
export function normalizeProductType(value, template) {
  return normalizeProductValue(
    value,
    isServiceTemplate(template) ? "gender" : "diet",
  );
}
