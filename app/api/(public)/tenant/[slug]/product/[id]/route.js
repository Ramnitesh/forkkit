import { getDb, ensureSchema } from "@/lib/mongodb";

import { publicJson, err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";

/**
 * GET /api/tenant/:slug/product/:id - public product detail with a minimal
 * tenant snippet for theming.
 */
export async function GET(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { slug, id } = await params;

  const { rows: tenantRows } = await db.query(
    `
      SELECT
        id,
        name,
        "primaryColor",
        "accentColor",
        slug,
        template,
        industry,
        "industrySetup",
        "storefrontSettings"
      FROM tenants
      WHERE slug=$1
    `,
    [slug],
  );

  const tenant = tenantRows[0];

  if (!tenant) {
    return err("tenant not found", 404);
  }

  const suspended = await tenantSuspendedGuard(tenant.id);

  if (suspended) return suspended;

  const { rows: productRows } = await db.query(
    `
      SELECT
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
        addons,
        "stockQty"
      FROM products
      WHERE id=$1
      AND "tenantId"=$2
    `,
    [id, tenant.id],
  );

  const product = productRows[0];

  if (!product) {
    return err("product not found", 404);
  }

  return publicJson(
    {
      product,

      tenant: {
        name: tenant.name,
        primaryColor: tenant.primaryColor,
        accentColor: tenant.accentColor,
        slug: tenant.slug,
        template: tenant.template,
        industry: tenant.industry,
        industrySetup: tenant.industrySetup,
        storefrontSettings: tenant.storefrontSettings,
      },
    },
    60,
  );
}