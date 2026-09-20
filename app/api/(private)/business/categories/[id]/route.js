import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err, normalizeCategoryTemplate } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";

/** PUT/DELETE /api/business/categories/:id */
export async function PUT(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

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

  return json({
    success: true,
    category: rows[0],
  });
}

export async function DELETE(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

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