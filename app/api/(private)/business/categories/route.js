import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err, normalizeCategoryTemplate } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";

/** GET/POST /api/business/categories */
export async function GET(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request);

  if (error) return error;

  const { rows: categories } = await db.query(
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
      WHERE "tenantId"=$1
      ORDER BY "orderIndex"
    `,
    [user.tenantId],
  );

  return json({
    categories,
  });
}

export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const body = await request.json();

  const name = String(body.name || "").trim();

  if (!name) {
    return err("Missing category name", 400);
  }

  const { customVariants, customAddons, customFlags } =
    normalizeCategoryTemplate(body);

  const { rows } = await db.query(
    `
      SELECT
        COALESCE(
          MAX("orderIndex"),
          0
        ) + 1 AS "nextOrder"
      FROM categories
      WHERE "tenantId"=$1
    `,
    [user.tenantId],
  );

  const orderIndex = Number(rows[0]?.nextOrder || 1);

  const id = uuid();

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
      VALUES (
        $1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb
      )
    `,
    [
      id,
      user.tenantId,
      name,
      orderIndex,
      body.icon || null,
      JSON.stringify(customVariants),
      JSON.stringify(customAddons),
      JSON.stringify(customFlags),
    ],
  );

  const { rows: categoryRows } = await db.query(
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
    `,
    [id],
  );

  return json({
    success: true,
    category: categoryRows[0],
  });
}