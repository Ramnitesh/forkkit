import {
  addonKeyForIndex,
  buildProductSelection,
  hasCompleteVariantOptionIds,
} from "@/lib/catalog/product-options";
import { sanitizeVariants } from "@/lib/catalog/product-sync";
import {
  sanitizeVariantCombinations,
  usesVariantCombinations,
} from "@/lib/catalog/variant-combinations";

/**
 * Re-price product lines that use a generated variant matrix from catalog
 * data. Non-catalog lines and products without a matrix retain their existing
 * order flow.
 */
export async function applyVariantCombinationPricing(db, tenantId, items) {
  const productIds = [
    ...new Set(
      (Array.isArray(items) ? items : [])
        .map((item) =>
          String(item?.productId || item?.catalogId || item?.id || "").trim(),
        )
        .filter(Boolean),
    ),
  ];

  if (!productIds.length) return { ok: true, items };

  const { rows } = await db.query(
    `
      SELECT id, name, price, "discountPrice", variants,
             "variantCombinations", "variantPricingMode", addons, diet
      FROM products
      WHERE "tenantId"=$1
        AND id = ANY($2::text[])
    `,
    [tenantId, productIds],
  );
  const products = new Map(rows.map((product) => [String(product.id), product]));
  const pricedItems = [];

  for (const item of items) {
    const id = String(item?.productId || item?.catalogId || item?.id || "");
    const product = products.get(id);
    const rawCombinations = Array.isArray(product?.variantCombinations)
      ? product.variantCombinations
      : [];

    if (!product || !usesVariantCombinations(product)) {
      pricedItems.push(item);
      continue;
    }

    const variants = sanitizeVariants(product.variants);
    const variantCombinations = sanitizeVariantCombinations(
      rawCombinations,
      variants,
    );

    if (
      variantCombinations.length !== rawCombinations.length ||
      !hasCompleteVariantOptionIds(variants, item.variantOptionIds)
    ) {
      return {
        ok: false,
        error: `Please reselect the options for ${product.name || item.name || "this product"}.`,
      };
    }

    const addonNames = new Set(
      (Array.isArray(item.addons) ? item.addons : [])
        .map((addon) => String(addon?.name || "").trim().toLowerCase())
        .filter(Boolean),
    );
    const selectedAddons = {};
    const addons = Array.isArray(product.addons) ? product.addons : [];

    addons.forEach((addon, index) => {
      if (addonNames.has(String(addon?.name || "").trim().toLowerCase())) {
        selectedAddons[addonKeyForIndex(addon, index)] = true;
      }
    });

    const selection = buildProductSelection(
      { ...product, variants, variantCombinations },
      {
        variantOptionIds: item.variantOptionIds,
        selectedAddonIds: item.addonIds,
        selectedAddons,
        message: item.cakeMessage,
      },
    );

    if (!selection.combinationAvailable) {
      return {
        ok: false,
        error: `The selected combination for ${product.name || item.name || "this product"} is unavailable. Please choose another option.`,
      };
    }

    pricedItems.push({
      ...item,
      /* A price the cashier changed at the counter stands. */
      unitPrice: item.priceOverridden ? item.unitPrice : selection.unitPrice,
      price: item.priceOverridden ? item.unitPrice : selection.unitPrice,
      variantLabel: selection.variantLabel,
      variantKey: selection.variantKey,
      variantOptionIds: selection.variantOptionIds,
      addonIds: selection.addonIds,
      addons: selection.addons,
      cakeMessage: selection.cakeMessage,
      diet: selection.diet,
    });
  }

  return { ok: true, items: pricedItems };
}
