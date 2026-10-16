import { getDb, ensureSchema } from "@/lib/mongodb";
import { normalizeProductType } from "@/lib/product-types";
import { normalizeBadges } from "@/lib/badges";
import { sanitizeVariants, sanitizeAddons } from "@/lib/product-sync";

import { json, err, buildUpdate } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";

/** PUT/DELETE /api/business/products/:id */
export async function PUT(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "edit");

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

  if (Object.prototype.hasOwnProperty.call(body, "badges")) {
    body.badges = normalizeBadges(body.badges);
  }

  if (Object.prototype.hasOwnProperty.call(body, "variants")) {
    body.variants = sanitizeVariants(body.variants);
  }

  if (Object.prototype.hasOwnProperty.call(body, "addons")) {
    body.addons = sanitizeAddons(body.addons);
  }

  /*
   * Retail stock arrives from a number input, so it can be "", null or a
   * float. Normalise to null (not tracked) or a whole number >= 0 before it
   * reaches buildUpdate.
   */
  if (Object.prototype.hasOwnProperty.call(body, "stockQty")) {
    const rawStock = body.stockQty;

    if (rawStock === null || rawStock === undefined || rawStock === "") {
      body.stockQty = null;
    } else {
      const parsed = Math.floor(Number(rawStock));

      if (!Number.isFinite(parsed) || parsed < 0) {
        return err("Stock must be a whole number of zero or more", 400);
      }

      body.stockQty = parsed;
    }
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
    "stockQty",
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

  const { user, error } = await requirePermission(request, "products", "delete");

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