/* =========================================================
   HELPERS
========================================================= */
export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const normalizeCode = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/*
 * The catalog stores a barcode but not a separate SKU column. Derive a
 * stable, readable SKU for display/printing from the category + product
 * name + record id so staff still get a consistent human code on labels.
 */
export const skuFor = (product, categories = []) => {
  if (!product) return "SKU-0000";

  /* A SKU the business entered wins over the derived one. */
  if (product.sku) return product.sku;

  const cat = categories.find((c) => c.id === product.categoryId);

  const prefix =
    (cat?.name || "SKU")
      .replace(/[^a-zA-Z]/g, "")
      .slice(0, 3)
      .toUpperCase()
      .padEnd(3, "X") || "SKU";

  const name =
    (product.name || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 4)
      .toUpperCase()
      .padEnd(4, "0") || "ITEM";

  const tail =
    String(product.id || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(-2)
      .toUpperCase()
      .padStart(2, "0") || "00";

  return `${prefix}-${name}-${tail}`;
};

/* =========================================================
   CATEGORY SCHEMA
========================================================= */
export function schemaFor(cat) {
  return {
    showVariants:
      Array.isArray(cat?.customVariants) && cat.customVariants.length > 0,

    showAddons: Array.isArray(cat?.customAddons) && cat.customAddons.length > 0,

    showCakeMessage: !!cat?.customFlags?.allowCakeMessage,
    showExpiryDates: !!cat?.customFlags?.hasExpiryDate,
  };
}
