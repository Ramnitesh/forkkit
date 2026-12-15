/*
 * The SKU shown on labels and in the dashboard when a product has none of its own is
 * built from the category, the name and the id (skuFor in
 * components/business/products/product-codes.js). This is the same code as SQL,
 * lower-cased and without dashes, so a search can match it. `alias` is the products table.
 */
export function derivedSkuSql(alias = "p") {
  const category = `COALESCE((SELECT c.name FROM categories c WHERE c.id = ${alias}."categoryId"), 'SKU')`;
  const prefix = `RPAD(UPPER(LEFT(REGEXP_REPLACE(${category}, '[^a-zA-Z]', '', 'g'), 3)), 3, 'X')`;
  const name = `RPAD(UPPER(LEFT(REGEXP_REPLACE(COALESCE(${alias}.name, ''), '[^a-zA-Z0-9]', '', 'g'), 4)), 4, '0')`;
  const tail = `LPAD(UPPER(RIGHT(REGEXP_REPLACE(${alias}.id, '[^a-zA-Z0-9]', '', 'g'), 2)), 2, '0')`;

  return `LOWER(${prefix} || ${name} || ${tail})`;
}
