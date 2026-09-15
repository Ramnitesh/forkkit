import { v4 as uuid } from "uuid";

import { buildStarter } from "./templates.js";
import { normalizeProductType } from "./product-types.js";

function jsonValue(value) {
  if (value === undefined || value === null) return null;

  return typeof value === "object" ? JSON.stringify(value) : value;
}

export async function createStarterCatalog(db, tenantId, template) {
  const themeCfg = buildStarter(template);

  if (!themeCfg) {
    throw new Error("Invalid storefront template");
  }

  const categories = (themeCfg.categories || []).map((category, index) => ({
    id: uuid(),
    tenantId,
    name: category.name,
    orderIndex: index + 1,
    icon: category.icon,
  }));

  for (const category of categories) {
    await db.query(
      `
        INSERT INTO categories (
          id,
          "tenantId",
          name,
          "orderIndex",
          icon,
          "customVariants",
          "customAddons",
          "customFlags"
        )
        VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb)
      `,
      [
        category.id,
        category.tenantId,
        category.name,
        category.orderIndex,
        category.icon,
        JSON.stringify([]),
        JSON.stringify([]),
        JSON.stringify({}),
      ],
    );
  }

  const categoryIdByName = Object.fromEntries(
    categories.map((category) => [category.name, category.id]),
  );

  const products = (themeCfg.products || [])
    .map((product) => ({
      id: uuid(),
      tenantId,
      categoryId: categoryIdByName[product.cat],
      name: product.name,
      description: product.description || "",
      images: product.images || [],
      price: product.price,
      discountPrice: product.discountPrice || null,
      rating: product.rating || null,
      badges: product.badges || [],
      available: true,
      diet: normalizeProductType(product.diet, template),
      allowCakeMessage: !!product.allowCakeMessage,
      variants: (product.variants || []).map((variant) => ({
        id: uuid(),
        name: variant.name,
        options: variant.options,
      })),
      addons: (product.addons || []).map((addon) => ({
        id: uuid(),
        name: addon.name,
        price: addon.price,
      })),
    }))
    .filter((product) => product.categoryId);

  for (const product of products) {
    await db.query(
      `
        INSERT INTO products (
          id,
          "tenantId",
          "categoryId",
          name,
          description,
          images,
          price,
          "discountPrice",
          rating,
          badges,
          available,
          diet,
          "allowCakeMessage",
          variants,
          addons
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      `,
      [
        product.id,
        product.tenantId,
        product.categoryId,
        product.name,
        product.description,
        jsonValue(product.images),
        product.price,
        product.discountPrice,
        product.rating,
        jsonValue(product.badges),
        product.available,
        product.diet,
        product.allowCakeMessage,
        jsonValue(product.variants),
        jsonValue(product.addons),
      ],
    );
  }

  return {
    categoriesCreated: categories.length,
    productsCreated: products.length,
  };
}
