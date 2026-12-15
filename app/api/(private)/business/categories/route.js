import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/core/mongodb";

import {
  json,
  err,
  normalizeCategoryTemplate,
  refuseBody,
} from "@/api/_lib/helpers";
import { requireAuth, requirePermission } from "@/api/_lib/auth";
import { getCatalogEntitlement } from "@/lib/growth/plan-limits";
import {
  MAX_VARIANT_GROUPS,
  sanitizeVariantDefinitions,
} from "@/lib/catalog/variant-combinations";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { catalogName, withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

/** GET/POST /api/business/categories */
export async function GET(request) {
  const db = getDb();

  const { user, error } = await requireAuth(request);

  if (error) return error;

  /*
   * Outlet context switch: ?outletId= scopes the list to one branch;
   * shared rows (outletId NULL) are always included. Omitted = all.
   */
  const { searchParams } = new URL(request.url);

  const outletId = searchParams.get("outletId") || null;

  const { rows: categories } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        "outletId",
        name,
        "orderIndex" AS "order",
        icon,
        "customVariants",
        "customAddons",
        "customFlags"
      FROM categories
      WHERE "tenantId"=$1
        AND ($2::text IS NULL OR "outletId" = $2::text OR "outletId" IS NULL)
      ORDER BY "orderIndex"
    `,
    [user.tenantId, outletId],
  );

  return json({
    categories: withDisplayNames(
      categories.map((category) => ({
        ...category,
        customVariants: sanitizeVariantDefinitions(category.customVariants),
      })),
    ),
  });
}

export async function POST(request) {
  const db = getDb();

  const { user, error } = await requirePermission(request, "products", "create");

  if (error) return error;

  const body = await request.json();
  const invalid = refuseBody(privateBodies.category, body);
  if (invalid) return invalid;

  const name = catalogName(body.name);

  if (!name) {
    return err("Missing category name", 400);
  }

  /*
   * Plan limit (server-authoritative): the tenant's category limit is
   * resolved from active features. A null limit means unlimited; the free
   * tier allows a fixed set of categories. The business page blocks this
   * client-side too and deep-links to the Features page on
   * CATEGORY_LIMIT_REACHED - this is the same boundary enforced here so
   * API calls can't punch through it.
   */
  const { rows: countRows } = await db.query(
    `
      SELECT COUNT(*)::int AS count
      FROM categories
      WHERE "tenantId" = $1
    `,
    [user.tenantId],
  );

  const { categoryLimit } = await getCatalogEntitlement(user.tenantId);

  if (
    categoryLimit !== null &&
    Number(countRows[0]?.count || 0) >= categoryLimit
  ) {
    return err(
      `You have reached the ${categoryLimit}-category limit of your current plan. Enable a catalog feature to add more.`,
      403,
      "CATEGORY_LIMIT_REACHED",
    );
  }

  const { customVariants: rawVariants, customAddons, customFlags } =
    normalizeCategoryTemplate(body);
  const customVariants = sanitizeVariantDefinitions(rawVariants);

  if (customVariants.length > MAX_VARIANT_GROUPS) {
    return err(`Use no more than ${MAX_VARIANT_GROUPS} variant groups.`, 400);
  }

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
    category: withDisplayName(categoryRows[0]),
  });
}