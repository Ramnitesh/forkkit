import { getDb, ensureSchema } from "@/lib/core/mongodb";

import {
  json,
  err,
  normalizeCategoryTemplate,
  refuseBody,
} from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import {
  syncVariantsFromCategory,
  syncAddonsFromCategory,
} from "@/lib/catalog/product-sync";
import {
  MAX_VARIANT_GROUPS,
  MAX_VARIANT_COMBINATIONS,
  sanitizeVariantDefinitions,
  syncVariantCombinations,
  variantCombinationCount,
} from "@/lib/catalog/variant-combinations";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { catalogName, withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

/** PUT/DELETE /api/business/categories/:id */
export async function PUT(request, { params }) {
  const db = getDb();

  const { user, error } = await requirePermission(request, "products", "edit");

  if (error) return error;

  const { id: categoryId } = await params;

  const body = await request.json();
  const invalid = refuseBody(privateBodies.category, body);
  if (invalid) return invalid;

  const setParts = [];
  const values = [];
  let index = 1;
  let customVariantsForSync = null;

  if (body.name !== undefined) {
    setParts.push(`"name"=$${index++}`);
    values.push(catalogName(body.name));
  }

  if (body.icon !== undefined) {
    setParts.push(`"icon"=$${index++}`);
    values.push(body.icon);
  }

  if (body.orderIndex !== undefined) {
    setParts.push(`"orderIndex"=$${index++}`);
    values.push(Number(body.orderIndex));
  }

  if (body.customVariants !== undefined) {
    const { customVariants: rawVariants } = normalizeCategoryTemplate(body);
    const customVariants = sanitizeVariantDefinitions(rawVariants);

    if (customVariants.length > MAX_VARIANT_GROUPS) {
      return err(`Use no more than ${MAX_VARIANT_GROUPS} variant groups.`, 400);
    }

    customVariantsForSync = customVariants;

    const newCombinationCount = variantCombinationCount(customVariants);

    if (newCombinationCount > MAX_VARIANT_COMBINATIONS) {
      const { rows: productsWithMatrix } = await db.query(
        `
          SELECT "variantCombinations"
          FROM products
          WHERE "categoryId"=$1
            AND "tenantId"=$2
        `,
        [categoryId, user.tenantId],
      );

      if (
        productsWithMatrix.some(
          (product) =>
            Array.isArray(product.variantCombinations) &&
            product.variantCombinations.length > 0,
        )
      ) {
        return err(
          `This category change would exceed the ${MAX_VARIANT_COMBINATIONS.toLocaleString()} combination limit for a product pricing matrix. Reduce the option count first.`,
          400,
        );
      }
    }

    setParts.push(`"customVariants"=$${index++}::jsonb`);

    values.push(JSON.stringify(customVariants));
  }

  if (body.customAddons !== undefined) {
    const { customAddons } = normalizeCategoryTemplate(body);

    setParts.push(`"customAddons"=$${index++}::jsonb`);

    values.push(JSON.stringify(customAddons));
  }

  if (body.customFlags !== undefined) {
    setParts.push(`"customFlags"=$${index++}::jsonb`);

    values.push(JSON.stringify(body.customFlags));
  }

  if (!setParts.length) {
    return err("Nothing to update", 400);
  }

  await db.query(
    `
      UPDATE categories
      SET ${setParts.join(", ")}
      WHERE id=$${index}
      AND "tenantId"=$${index + 1}
    `,
    [...values, categoryId, user.tenantId],
  );

  const { rows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        name,
        "orderIndex" AS "order",
        icon,
        "customVariants",
        "customAddons",
        "customFlags"
      FROM categories
      WHERE id=$1
      AND "tenantId"=$2
    `,
    [categoryId, user.tenantId],
  );

  const category = rows[0];

  /*
   * Products inherit their variants and addons from the category. When
   * those definitions change, rebuild the affected arrays on every
   * product in the category so new options appear and deleted options
   * disappear. Product-specific price deltas/prices are preserved by
   * label/name. Only the definitions that actually changed are touched.
   */
  const variantsChanged = body.customVariants !== undefined;
  const addonsChanged = body.customAddons !== undefined;

  if (category && (variantsChanged || addonsChanged)) {
    const { rows: products } = await db.query(
      `
        SELECT id, variants, addons, "variantCombinations", price, "discountPrice"
        FROM products
        WHERE "categoryId"=$1
        AND "tenantId"=$2
      `,
      [categoryId, user.tenantId],
    );

    for (const product of products) {
      const nextVariants = variantsChanged
        ? syncVariantsFromCategory(
            product.variants,
            customVariantsForSync || category.customVariants,
          )
        : product.variants;

      const nextAddons = addonsChanged
        ? syncAddonsFromCategory(product.addons, category.customAddons)
        : product.addons;
      const basePrice =
        Number(product.discountPrice) > 0 &&
        Number(product.discountPrice) < Number(product.price)
          ? Number(product.discountPrice)
          : Number(product.price || 0);
      const nextCombinations = variantsChanged
        ? syncVariantCombinations(
            product.variantCombinations,
            nextVariants,
            basePrice,
          )
        : product.variantCombinations;

      await db.query(
        `
          UPDATE products
          SET variants=$1::jsonb, addons=$2::jsonb,
              "variantCombinations"=$3::jsonb
          WHERE id=$4
          AND "tenantId"=$5
        `,
        [
          JSON.stringify(nextVariants || []),
          JSON.stringify(nextAddons || []),
          JSON.stringify(nextCombinations || []),
          product.id,
          user.tenantId,
        ],
      );
    }
  }

  return json({
    success: true,
    category: withDisplayName(category),
  });
}

export async function DELETE(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "delete");

  if (error) return error;

  const { id: categoryId } = await params;

  const { rows: productCount } = await db.query(
    `
      SELECT COUNT(*)::int AS count
      FROM products
      WHERE "categoryId"=$1
      AND "tenantId"=$2
    `,
    [categoryId, user.tenantId],
  );

  if (productCount[0].count > 0) {
    return err(
      `Cannot delete - ${productCount[0].count} product(s) still use this category. Move or delete them first.`,
      400,
    );
  }

  await db.query(
    `
      DELETE FROM categories
      WHERE id=$1
      AND "tenantId"=$2
    `,
    [categoryId, user.tenantId],
  );

  return json({
    success: true,
  });
}