import { ensureVariantIds } from "@/lib/catalog/variant-combinations";

/*
 * Category -> product variant/addon synchronisation.
 *
 * Products inherit their variant and addon *definitions* from the
 * category they belong to. The only product-specific data is the price
 * delta on a variant option and the price on an addon - both of which
 * are keyed by label/name.
 *
 * These helpers are pure and run both on the server (when a category is
 * edited, so existing products stay in sync) and on the client (when the
 * product editor opens, so the form reflects the current category and a
 * deleted option can never be re-saved).
 *
 * Historical orders are unaffected: an order stores its own cart line
 * snapshot, never a live reference to these arrays.
 */

/** Normalise a variant option (object or bare string) to its label. */
export function optionLabel(option) {
  const raw =
    option && typeof option === "object" ? option.label : option;

  return String(raw || "").trim();
}

/**
 * Rebuild a product's variants from its category's variants, carrying
 * over the product's price deltas for options whose label still exists.
 *
 * - New options added to the category appear on the product.
 * - Options removed from the category disappear from the product.
 * - Variants removed from the category disappear from the product.
 * - The first option of every variant is the base and gets delta 0.
 */
export function syncVariantsFromCategory(productVariants, categoryVariants) {
  const previousById = new Map();
  const previousByName = new Map();

  for (const variant of ensureVariantIds(productVariants)) {
    const name = String(variant?.name || "").trim();

    if (name) {
      previousById.set(variant.id, variant);
      previousByName.set(name.toLowerCase(), variant);
    }
  }

  const out = [];

  for (const categoryVariant of ensureVariantIds(categoryVariants)) {
    const name = String(categoryVariant?.name || "").trim();

    if (!name) continue;

    const previousVariant =
      previousById.get(categoryVariant.id) ||
      previousByName.get(name.toLowerCase());

    const previousOptionsById = new Map();
    const previousByLabel = new Map();

    for (const option of previousVariant?.options || []) {
      const label = optionLabel(option).toLowerCase();

      if (option?.id) previousOptionsById.set(option.id, option);
      if (label) previousByLabel.set(label, option);
    }

    const seen = new Set();
    const options = [];

    for (const categoryOption of categoryVariant?.options || []) {
      const label = optionLabel(categoryOption);

      if (!label) continue;

      const key = label.toLowerCase();

      if (seen.has(key)) continue;

      seen.add(key);

      const oldOption =
        previousOptionsById.get(categoryOption.id) || previousByLabel.get(key);

      options.push({
        id: categoryOption.id,
        label,
        priceDelta: Number(oldOption?.priceDelta) || 0,
      });
    }

    if (!options.length) continue;

    /* Base option carries no delta. */
    options[0].priceDelta = 0;

    out.push({ id: categoryVariant.id, name, options });
  }

  return out;
}

/**
 * Coerce an incoming product variants array into the canonical shape,
 * dropping blank entries. The first option of each variant is the base
 * and carries no delta.
 */
export function sanitizeVariants(variants) {
  return ensureVariantIds(variants)
    .map((variant) => {
      const seen = new Set();
      const options = [];

      for (const option of variant.options) {
        const label = optionLabel(option);

        if (!label) continue;

        const key = label.toLowerCase();

        if (seen.has(key)) continue;

        seen.add(key);

        options.push({
          id: option.id,
          label,
          priceDelta: Number(option?.priceDelta) || 0,
        });
      }

      if (options.length) options[0].priceDelta = 0;

      return {
        id: variant.id,
        name: String(variant?.name || "").trim(),
        options,
      };
    })
    .filter((variant) => variant.name && variant.options.length);
}

/**
 * Coerce an incoming product addons array into the canonical shape,
 * dropping blank entries.
 */
export function sanitizeAddons(addons) {
  return (Array.isArray(addons) ? addons : [])
    .map((addon) => ({
      name: String(addon?.name || "").trim(),

      price: Number(addon?.price) || 0,
    }))
    .filter((addon) => addon.name);
}

/**
 * Rebuild a product's addons from its category's addons, carrying over
 * the product's prices for addons whose name still exists.
 */
export function syncAddonsFromCategory(productAddons, categoryAddons) {
  const previous = new Map();

  for (const addon of productAddons || []) {
    const name = String(addon?.name || "").trim().toLowerCase();

    if (name) previous.set(name, addon);
  }

  const seen = new Set();
  const out = [];

  for (const categoryAddon of categoryAddons || []) {
    const name = String(categoryAddon?.name || "").trim();

    if (!name) continue;

    const key = name.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);

    out.push({ name, price: Number(previous.get(key)?.price) || 0 });
  }

  return out;
}
