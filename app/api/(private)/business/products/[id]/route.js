import { getDb, ensureSchema } from "@/lib/mongodb";
import { normalizeProductType } from "@/lib/product-types";

import { json, err, buildUpdate } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";

/** PUT/DELETE /api/business/products/:id */
export async function PUT(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const { id: productId } = await params;

  const body = await request.json();

  const { rows: tenantRows } = await db.query(
    `SELECT template FROM tenants WHERE id = $1 LIMIT 1`,
    [user.tenantId],
  );

  if (!tenantRows[0]) {
    return err("Tenant not found", 404);
  }

  if (Object.prototype.hasOwnProperty.call(body, "diet")) {
    body.diet = normalizeProductType(body.diet, tenantRows[0].template);
  }

  const allowed = [
    "categoryId",
    "name",
    "description",
    "images",
    "price",
    "discountPrice",
    "rating",
    "badges",
    "available",
    "diet",
    "allowCakeMessage",
    "variants",
    "addons",
  ];

  const { set, values } = buildUpdate(body, allowed);

  if (!set.length) {
    return err("Nothing to update", 400);
  }

  await db.query(
    `
      UPDATE products
      SET ${set.join(", ")}
      WHERE id=$${values.length + 1}
      AND "tenantId"=$${values.length + 2}
    `,
    [...values, productId, user.tenantId],
  );

  return json({
    success: true,
  });
}

export async function DELETE(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const { id: productId } = await params;

  await db.query(
    `
      DELETE FROM products
      WHERE id=$1
      AND "tenantId"=$2
    `,
    [productId, user.tenantId],
  );

  return json({
    success: true,
  });
}