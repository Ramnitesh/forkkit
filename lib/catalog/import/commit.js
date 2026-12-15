/* Saves a reviewed import: all of it, or nothing. */
import crypto from "node:crypto";

import { withTransaction } from "../../core/transaction.mjs";
import { uniqueProductSlug } from "../product-slug.js";
import { normalizeProductValue } from "../product-types.js";
import { nameKey } from "./match.mjs";
import { parseAmount } from "./rows.mjs";
import { catalogName } from "../display-names.js";

export class ImportError extends Error {
  constructor(message, status = 400, code = undefined) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const text = (value) => String(value ?? "").trim();

async function loadCategories(client, tenantId) {
  const { rows } = await client.query(
    `SELECT id, name, "orderIndex" FROM categories WHERE "tenantId" = $1`,
    [tenantId],
  );
  return rows;
}

/* Returns a lookup of category name → id, creating the ones that are missing. */
async function ensureCategories(client, tenantId, names, limit) {
  const existing = await loadCategories(client, tenantId);
  const ids = new Map(existing.map((category) => [nameKey(category.name), category.id]));
  const missing = new Map();

  for (const name of names) {
    const key = nameKey(name);
    if (key && !ids.has(key)) missing.set(key, name);
  }

  if (limit !== null && missing.size && existing.length + missing.size > limit) {
    throw new ImportError(
      `Your plan allows up to ${limit} categories and this import adds ${missing.size} to your ${existing.length}.`,
      403,
      "CATEGORY_LIMIT_REACHED",
    );
  }

  let orderIndex = Math.max(0, ...existing.map((category) => Number(category.orderIndex) || 0));

  for (const [key, name] of missing) {
    const id = crypto.randomUUID();
    orderIndex += 1;
    await client.query(
      `INSERT INTO categories (id, "tenantId", name, "orderIndex", "customVariants", "customAddons", "customFlags")
       VALUES ($1, $2, $3, $4, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)`,
      [id, tenantId, catalogName(name), orderIndex],
    );
    ids.set(key, id);
  }

  return { ids, created: missing.size };
}

/* A SKU belongs to one product of the store, whichever case it is typed in. */
async function checkSkuFree(client, tenantId, row, exceptId = null) {
  const sku = text(row.sku).slice(0, 64);
  if (!sku) return;

  const { rows: taken } = await client.query(
    `SELECT 1 FROM products WHERE "tenantId" = $1 AND LOWER(sku) = LOWER($2) AND ($3::text IS NULL OR id <> $3::text) LIMIT 1`,
    [tenantId, sku, exceptId],
  );

  if (taken.length) throw new ImportError(`"${text(row.name)}": another product already uses the SKU ${sku}.`);
}

async function createProduct(client, { tenantId, outletId, labelKind }, row, categoryId) {
  const id = crypto.randomUUID();
  const name = catalogName(text(row.name));
  const price = parseAmount(row.price);
  const discountPrice = parseAmount(row.discountPrice);
  const stockQty = parseAmount(row.stockQty);
  const description = text(row.description);

  await checkSkuFree(client, tenantId, row);

  const slug = await uniqueProductSlug(client, tenantId, name, { description, price, discountPrice, id });

  await client.query(
    `INSERT INTO products (
       id, "tenantId", "categoryId", "outletId", name, slug, description, images, price, "discountPrice",
       badges, available, diet, variants, "variantCombinations", addons, "stockQty", barcode, sku
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, '[]'::jsonb, $8, $9, '[]'::jsonb, TRUE, $10,
       '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, $11, $12, $13)`,
    [
      id,
      tenantId,
      categoryId,
      outletId,
      name,
      slug,
      description,
      price,
      discountPrice,
      normalizeProductValue(row.diet, labelKind),
      stockQty,
      text(row.barcode).slice(0, 64) || null,
      text(row.sku).slice(0, 64) || null,
    ],
  );
}

/* Changes only the fields the row fills in; the name and address stay. */
async function updateProduct(client, { tenantId, outletId, labelKind }, row, categoryId) {
  const { rows } = await client.query(
    `SELECT price, "discountPrice" FROM products
     WHERE id = $1 AND "tenantId" = $2
       AND ($3::text IS NULL OR "outletId" = $3::text OR "outletId" IS NULL)
     FOR UPDATE`,
    [row.productId, tenantId, outletId],
  );

  if (!rows[0]) throw new ImportError(`"${text(row.name)}" no longer exists.`, 404);

  await checkSkuFree(client, tenantId, row, row.productId);

  const price = parseAmount(row.price);
  const discountPrice = parseAmount(row.discountPrice);
  const nextPrice = price ?? Number(rows[0].price);
  const nextDiscount = discountPrice ?? rows[0].discountPrice;

  if (nextDiscount !== null && Number(nextDiscount) > nextPrice) {
    throw new ImportError(`"${text(row.name)}": the discount price would be above the price.`);
  }

  await client.query(
    `UPDATE products SET
       price = COALESCE($3, price),
       "discountPrice" = COALESCE($4, "discountPrice"),
       description = COALESCE($5, description),
       diet = COALESCE($6, diet),
       "stockQty" = COALESCE($7, "stockQty"),
       barcode = COALESCE($8, barcode),
       "categoryId" = COALESCE($9, "categoryId"),
       sku = COALESCE($10, sku)
     WHERE id = $1 AND "tenantId" = $2`,
    [
      row.productId,
      tenantId,
      price,
      discountPrice,
      text(row.description) || null,
      text(row.diet) ? normalizeProductValue(row.diet, labelKind) : null,
      parseAmount(row.stockQty),
      text(row.barcode).slice(0, 64) || null,
      categoryId,
      text(row.sku).slice(0, 64) || null,
    ],
  );
}

/**
 * `rows` must already have passed rowErrors(). `limits` carries the plan's
 * productLimit and categoryLimit, where null means unlimited.
 */
export function importProducts(pool, { tenantId, outletId = null, labelKind, limits, rows }) {
  const creates = rows.filter((row) => row.action === "create");
  const updates = rows.filter((row) => row.action === "update");
  const scope = { tenantId, outletId, labelKind };

  return withTransaction(pool, async (client) => {
    /* Two imports of one store wait here, so both cannot fit the same allowance. */
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`product-import:${tenantId}`]);

    if (limits.productLimit !== null && creates.length) {
      const { rows: counted } = await client.query(
        `SELECT COUNT(*)::int AS count FROM products WHERE "tenantId" = $1`,
        [tenantId],
      );
      const remaining = Math.max(0, limits.productLimit - counted[0].count);

      if (creates.length > remaining) {
        throw new ImportError(
          `Your plan allows up to ${limits.productLimit} products. You can add ${remaining} more, but this import adds ${creates.length}.`,
          403,
          "PRODUCT_LIMIT_REACHED",
        );
      }
    }

    const categories = await ensureCategories(
      client,
      tenantId,
      [...creates, ...updates].map((row) => text(row.category)),
      limits.categoryLimit,
    );
    const categoryId = (row) => categories.ids.get(nameKey(row.category)) || null;

    for (const row of creates) await createProduct(client, scope, row, categoryId(row));
    for (const row of updates) await updateProduct(client, scope, row, categoryId(row));

    return { created: creates.length, updated: updates.length, categoriesCreated: categories.created };
  });
}
