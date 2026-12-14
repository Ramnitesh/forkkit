/*
 * Shared product-option selection and rendering helpers.
 *
 * Storefront product pages, the POS register and every order view need to
 * agree on what a selected variant/add-on/message means. This module owns
 * that shape so a line created on the storefront can be recalled in POS and
 * an option-only edit cannot silently lose its detail.
 *
 * Canonical item option fields:
 *   variantLabel: "Size: M | Colour: Red"
 *   variantKey:   stable key used to keep different selections as separate
 *                 cart lines
 *   addons:       [{ name, price }]
 *   cakeMessage:  customer/industry-specific message on the item
 *   notes:        free-form item note
 *   diet:         diet/gender marker
 */

import {
  ensureVariantIds,
  usesVariantCombinations,
  variantCombinationKey,
} from "@/lib/catalog/variant-combinations";

const roundMoney = (value) => Math.round(Number(value || 0) * 100) / 100;

export function productHasOptions(product) {
  return (
    (Array.isArray(product?.variants) && product.variants.length > 0) ||
    (Array.isArray(product?.addons) && product.addons.length > 0) ||
    Boolean(product?.allowCakeMessage)
  );
}

export function variantKeyForIndex(variant, index) {
  return variant?.id || `variant-${index}`;
}

export function addonKeyForIndex(addon, index) {
  return addon?.id || `addon-${index}`;
}

export function hasCompleteVariantOptionIds(variants, optionIds) {
  const groups = ensureVariantIds(variants);

  return (
    groups.length > 0 &&
    groups.every(
      (variant) =>
        optionIds?.[variant.id] &&
        variant.options.some((option) => option.id === optionIds[variant.id]),
    )
  );
}

/**
 * Resolve one product selection into the fields persisted on an order item.
 * `variantIdx` and `selectedAddons` are keyed by the helper keys above, so
 * callers with sanitized (id-less) product options work identically.
 */
export function buildProductSelection(
  product,
  {
    variantIdx = {},
    variantOptionIds = null,
    selectedAddons = {},
    selectedAddonIds = [],
    message = "",
  } = {},
) {
  const variants = ensureVariantIds(product?.variants);
  const addons = Array.isArray(product?.addons) ? product.addons : [];

  let variantDelta = 0;
  const variantLabels = [];
  const selectedOptions = {};

  variants.forEach((variant, index) => {
    const key = variantKeyForIndex(variant, index);
    const options = Array.isArray(variant.options) ? variant.options : [];
    const requestedOptionId = variantOptionIds?.[variant.id];
    const requestedIndex = Number(variantIdx[key] ?? 0);
    const option = requestedOptionId
      ? options.find((item) => item.id === requestedOptionId)
      : options[requestedIndex] || options[0];

    if (!option) return;

    selectedOptions[variant.id] = option.id;
    variantDelta += Number(option.priceDelta || 0);
    variantLabels.push(`${variant.name}: ${option.label}`);
  });

  const requestedAddonIds = new Set(
    Array.isArray(selectedAddonIds) ? selectedAddonIds.map(String) : [],
  );
  const pickedAddons = addons
    .map((addon, index) => ({
      id: addonKeyForIndex(addon, index),
      name: addon.name,
      price: addon.price,
    }))
    .filter(
      (addon) =>
        requestedAddonIds.has(String(addon.id)) ||
        Boolean(selectedAddons[addon.id]),
    )
    .map((addon) => ({
      ...addon,
      price: roundMoney(addon.price),
    }));

  const addonTotal = pickedAddons.reduce(
    (sum, addon) => sum + Number(addon.price || 0),
    0,
  );

  const listPrice = Number(product?.price || 0);
  const discountPrice = Number(product?.discountPrice || 0);
  const base =
    discountPrice > 0 && discountPrice < listPrice ? discountPrice : listPrice;
  const variantLabel = variantLabels.join(" | ") || null;
  const variantKey = Object.keys(selectedOptions).length
    ? variantCombinationKey(selectedOptions)
    : null;
  const combinations = Array.isArray(product?.variantCombinations)
    ? product.variantCombinations
    : [];
  const combination = combinations.find(
    (item) =>
      item?.key === variantKey ||
      variantCombinationKey(item?.optionIds) === variantKey,
  );
  const hasCombinationMatrix =
    combinations.length > 0 && usesVariantCombinations(product);
  const combinationPrice = Number(combination?.price);
  const hasCombinationPrice =
    combination?.price !== null &&
    combination?.price !== undefined &&
    combination?.price !== "" &&
    Number.isFinite(combinationPrice) &&
    combinationPrice >= 0;
  const combinationAvailable =
    !hasCombinationMatrix ||
    Boolean(combination && combination.available !== false && hasCombinationPrice);

  return {
    unitPrice: roundMoney(
      (hasCombinationMatrix
        ? hasCombinationPrice
          ? combinationPrice
          : base + variantDelta
        : base + variantDelta) + addonTotal,
    ),
    variantLabel,
    variantKey,
    variantOptionIds: selectedOptions,
    addonIds: pickedAddons.map((addon) => addon.id),
    addons: pickedAddons,
    variantDelta: roundMoney(variantDelta),
    addonTotal: roundMoney(addonTotal),
    cakeMessage: String(message || "").trim() || null,
    diet: product?.diet || null,
    combinationAvailable,
    combinationFound: Boolean(combination),
  };
}

/**
 * Human-readable option lines for one stored order item. Used by the account
 * order views, POS cart, business orders list, invoice and success banner so
 * the same product always reads the same way everywhere.
 */
export function formatOrderItemOptions(
  item,
  { messageLabel = "Message", includePrices = false, includeNotes = true } = {},
) {
  const source = item || {};
  const lines = [];

  if (source.variantLabel) lines.push(String(source.variantLabel));

  const addons = Array.isArray(source.addons) ? source.addons : [];

  for (const addon of addons) {
    const name = String(addon?.name || "").trim();

    if (!name) continue;

    const price = Number(addon?.price || 0);
    lines.push(
      includePrices && price > 0
        ? `${name} (+₹${price.toLocaleString("en-IN")})`
        : name,
    );
  }

  const message = String(source.cakeMessage || "").trim();

  if (message) lines.push(`${messageLabel}: ${message}`);

  const note = String(source.notes || "").trim();

  if (includeNotes && note) lines.push(`Note: ${note}`);

  return lines;
}

/** A stable signature so two cart lines with different options stay separate. */
export function orderItemOptionSignature(item) {
  const source = item || {};

  return [
    source.variantKey || source.variantLabel || source.variantId || "",
    ...(Array.isArray(source.addons) ? source.addons : [])
      .map((addon) => `${addon?.name || ""}:${Number(addon?.price || 0)}`)
      .sort(),
    String(source.cakeMessage || "").trim(),
    String(source.notes || "").trim(),
  ].join("|");
}
