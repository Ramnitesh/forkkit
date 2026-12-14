import { v4 as uuid } from "uuid";

import {
  getDefaultAccommodationMenu,
  isAccommodationBusiness,
} from "./accommodation.js";
import { normalizeProductType } from "../catalog/product-types.js";

/**
 * Add the starter restaurant / meals menu for a hotel or guest house.
 *
 * Used when an existing business is switched to an accommodation type
 * without replacing its catalogue, and safe to call alongside
 * `createStarterCatalog` because every row is matched by name first.
 */
export async function seedDefaultAccommodationMenu(
  db,
  tenantId,
  { template, industry } = {},
) {
  if (!tenantId || !isAccommodationBusiness({ template, industry })) {
    return { categoriesCreated: 0, productsCreated: 0 };
  }

  const menu = getDefaultAccommodationMenu({ template, industry });

  if (!menu.categories.length) {
    return { categoriesCreated: 0, productsCreated: 0 };
  }

  const categoryIdByName = {};
  let categoriesCreated = 0;

  for (const category of menu.categories) {
    const { rows } = await db.query(
      `SELECT id FROM categories
       WHERE "tenantId" = $1 AND LOWER(name) = LOWER($2)
       LIMIT 1`,
      [tenantId, category.name],
    );

    if (rows[0]?.id) {
      categoryIdByName[category.name] = rows[0].id;
      continue;
    }

    const { rows: orderRows } = await db.query(
      `SELECT COALESCE(MAX("orderIndex"), 0) + 1 AS "orderIndex"
       FROM categories WHERE "tenantId" = $1`,
      [tenantId],
    );

    const id = uuid();

    await db.query(
      `
        INSERT INTO categories (
          id, "tenantId", name, "orderIndex", icon,
          "customVariants", "customAddons", "customFlags"
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb)
      `,
      [
        id,
        tenantId,
        category.name,
        Number(orderRows[0]?.orderIndex || 1),
        category.icon || "🍽️",
        JSON.stringify([]),
        JSON.stringify([]),
        JSON.stringify({}),
      ],
    );

    categoryIdByName[category.name] = id;
    categoriesCreated += 1;
  }

  let productsCreated = 0;

  for (const product of menu.products) {
    const categoryId = categoryIdByName[product.cat];

    if (!categoryId) continue;

    const { rows } = await db.query(
      `SELECT id FROM products
       WHERE "tenantId" = $1 AND LOWER(name) = LOWER($2)
       LIMIT 1`,
      [tenantId, product.name],
    );

    if (rows.length) continue;

    await db.query(
      `
        INSERT INTO products (
          id, "tenantId", "categoryId", name, description, images, price,
          "discountPrice", rating, badges, available, diet, "allowCakeMessage",
          variants, addons
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10::jsonb, $11, $12, $13, $14::jsonb, $15::jsonb)
      `,
      [
        uuid(),
        tenantId,
        categoryId,
        product.name,
        product.description || "",
        JSON.stringify(product.images || []),
        Number(product.price || 0),
        null,
        product.rating || null,
        JSON.stringify(product.badges || []),
        true,
        normalizeProductType(product.diet, template),
        false,
        JSON.stringify(
          (product.variants || []).map((variant) => ({
            id: uuid(),
            name: variant.name,
            options: variant.options,
          })),
        ),
        JSON.stringify(
          (product.addons || []).map((addon) => ({
            id: uuid(),
            name: addon.name,
            price: addon.price,
          })),
        ),
      ],
    );

    productsCreated += 1;
  }

  return { categoriesCreated, productsCreated };
}
