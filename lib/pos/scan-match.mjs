/*
 * Matching a scanned or typed code to a product. A code may be shorter or
 * longer than the stored one, so partial matches are accepted, but only when
 * no product matches exactly.
 */
export function normalizeScanCode(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .toLowerCase();
}

export function productMatchesCode(product, code) {
  const value = normalizeScanCode(code);

  if (!value) return false;

  const fields = [product?.barcode, product?.id, product?.sku];

  for (const field of fields) {
    const normalized = normalizeScanCode(field);

    if (!normalized) continue;

    if (normalized === value) return true;
    if (normalized.includes(value) && value.length >= 3) return true;
    if (value.includes(normalized) && normalized.length >= 3) return true;
  }

  return false;
}

const hasExactCode = (product, value) =>
  [product?.barcode, product?.id, product?.sku].some(
    (field) => normalizeScanCode(field) === value,
  );

export function findProductByCode(products, code) {
  const value = normalizeScanCode(code);

  if (!value) return undefined;

  return (
    products.find((product) => hasExactCode(product, value)) ||
    products.find((product) => productMatchesCode(product, value))
  );
}
