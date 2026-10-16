import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err, normalizeCategoryTemplate } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import {
  syncVariantsFromCategory,
  syncAddonsFromCategory,
} from "@/lib/product-sync";

/** PUT/DELETE /api/business/categories/:id */
export async function PUT(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "edit");

  if (error) return error;

  const { id: categoryId } = await params;

  const body = await request.json();

  const setParts = [];
  const values = [];
  let index = 1;

  if (body.name !== undefined) {
    setParts.push(`"name"=$${index++}`);
    values.push(String(body.name).trim());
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
    const { customVariants } = normalizeCategoryTemplate(body);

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
        SELECT id, variants, addons
        FROM products
        WHERE "categoryId"=$1
        AND "tenantId"=$2
      `,
      [categoryId, user.tenantId],
    );

    for (const product of products) {
      const nextVariants = variantsChanged
        ? syncVariantsFromCategory(product.variants, category.customVariants)
        : product.variants;

      const nextAddons = addonsChanged
        ? syncAddonsFromCategory(product.addons, category.customAddons)
        : product.addons;

      await db.query(
        `
          UPDATE products
          SET variants=$1::jsonb, addons=$2::jsonb
          WHERE id=$3
          AND "tenantId"=$4
        `,
        [
          JSON.stringify(nextVariants || []),
          JSON.stringify(nextAddons || []),
          product.id,
          user.tenantId,
        ],
      );
    }
  }

  return json({
    success: true,
    category,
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
      `Cannot delete — ${productCount[0].count} product(s) still use this category. Move or delete them first.`,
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