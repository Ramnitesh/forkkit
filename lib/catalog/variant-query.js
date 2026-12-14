import { slugify } from "@/lib/catalog/product-slug";

function variantKey(variant, index) {
  return variant?.id || `variant-${index}`;
}

function variantParam(variant, option) {
  const name = String(variant?.name || "variant");
  const label = String(option?.label || option?.name || "");
  const value =
    label.toLowerCase().startsWith(name.toLowerCase()) || !label
      ? label || name
      : `${name}-${label}`;

  return slugify(value, "");
}

export function selectionFromVariantQuery(search, variants = []) {
  const raw = new URLSearchParams(search).get("variant");

  if (!raw) return null;

  const tokens = raw.split(",").filter(Boolean);
  const selection = {};

  variants.forEach((variant, index) => {
    const token = tokens[index];

    if (!token) return;

    const optionIndex = (variant.options || []).findIndex(
      (option) => variantParam(variant, option) === token,
    );

    if (optionIndex >= 0) {
      selection[variantKey(variant, index)] = optionIndex;
    }
  });

  return selection;
}

export function variantQueryFromSelection(variants = [], selection = {}) {
  const tokens = variants
    .map((variant, index) => {
      const optionIndex = selection[variantKey(variant, index)] ?? 0;
      const option = (variant.options || [])[optionIndex];

      return option ? variantParam(variant, option) : "";
    })
    .filter(Boolean);

  return tokens.join(",");
}
