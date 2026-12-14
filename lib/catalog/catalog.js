import { v4 as uuid } from "uuid";

import { buildStarter } from "../storefront/templates.js";
import { getDefaultAccommodationMenu } from "../bookings/accommodation.js";
import { normalizeProductType } from "./product-types.js";
import { backfillProductSlugs, migrateProductSlugs } from "./product-slug.js";

function jsonValue(value) {
  if (value === undefined || value === null) return null;

  return typeof value === "object" ? JSON.stringify(value) : value;
}

/*
 * Placeholder catalogue for the free-text "Other" industry. We cannot know
 * what a custom business sells, so instead of dressing it up as a retail
 * store (Clothing, Footwear, ...) the admin gets neutral categories and
 * products they can rename.
 */
const GENERIC_CATEGORY_COUNT = 3;
const GENERIC_PRODUCTS_PER_CATEGORY = 2;

/* Keep demo catalogs small enough to feel like a starting point, not a takeover. */
const MAX_STARTER_CATEGORIES = 2;
const MAX_STARTER_PRODUCTS = 8;

function buildGenericCatalog() {
  const categories = Array.from(
    { length: GENERIC_CATEGORY_COUNT },
    (_, index) => ({
      name: `Category ${index + 1}`,
      icon: "📦",
    }),
  );

  let productNumber = 0;

  const products = categories.flatMap((category) =>
    Array.from({ length: GENERIC_PRODUCTS_PER_CATEGORY }, () => {
      productNumber += 1;

      return {
        cat: category.name,
        name: `Product ${productNumber}`,
        description: "",
        price: 0,
        images: [],
      };
    }),
  );

  return { categories, products };
}

export async function createStarterCatalog(
  db,
  tenantId,
  template,
  { generic = false } = {},
) {
  const themeCfg = buildStarter(template);

  if (!themeCfg) {
    throw new Error("Invalid storefront template");
  }

  /*
   * Hotels and guest houses sell rooms as resources, so their product
   * catalogue starts as a restaurant / meals menu instead of duplicate
   * room products. `createStarterCatalog` is used on signup and on
   * business-type changes that replace the catalogue.
   */
  const accommodationMenu = generic
    ? null
    : getDefaultAccommodationMenu(template);

  const { categories: starterCategories, products: starterProducts } =
    accommodationMenu && accommodationMenu.categories.length
      ? accommodationMenu
      : generic
        ? buildGenericCatalog()
        : themeCfg;

  const categories = (starterCategories || [])
    .slice(0, MAX_STARTER_CATEGORIES)
    .map((category, index) => ({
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

  const products = (starterProducts || [])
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
    .filter((product) => product.categoryId)
    .slice(0, MAX_STARTER_PRODUCTS);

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

  await backfillProductSlugs(db);
  await migrateProductSlugs(db);

  return {
    categoriesCreated: categories.length,
    productsCreated: products.length,
  };
}
