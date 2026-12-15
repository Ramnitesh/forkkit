/* Says which imported rows are products the store already has. */

export function nameKey(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/**
 * For each row: the existing product it matches (by barcode, then SKU, then name), and
 * whether an earlier row of the same file already has that name.
 */
export function matchRows(rows, products) {
  const byBarcode = new Map();
  const bySku = new Map();
  const byName = new Map();

  for (const product of products || []) {
    const barcode = String(product.barcode || "").trim();
    if (barcode) byBarcode.set(barcode, product);
    const sku = String(product.sku || "").trim().toLowerCase();
    if (sku) bySku.set(sku, product);
    const key = nameKey(product.name);
    if (key && !byName.has(key)) byName.set(key, product);
  }

  const seen = new Set();

  return rows.map((row) => {
    const key = nameKey(row.name);
    const barcode = String(row.barcode || "").trim();
    const sku = String(row.sku || "").trim().toLowerCase();
    const product =
      (barcode && byBarcode.get(barcode)) || (sku && bySku.get(sku)) || byName.get(key) || null;
    const repeated = Boolean(key) && seen.has(key);
    seen.add(key);

    return { product, repeated };
  });
}
