import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { publicJson, err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { sanitizeVariants } from "@/lib/catalog/product-sync";
import { sanitizeVariantCombinations } from "@/lib/catalog/variant-combinations";
import { withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

/**
 * GET /api/tenant/:slug/product/:product - public product detail. Accepts
 * the name-based slug or the legacy UUID.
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
        slug,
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
        "variantCombinations",
        "variantPricingMode",
        addons,
        "stockQty",
        "slugAliases"
      FROM products
      WHERE (slug = $1 OR id = $1 OR "slugAliases" ? $1)
      AND "tenantId"=$2
      ORDER BY (slug = $1) DESC
      LIMIT 1
    `,
    [id, tenant.id],
  );

  const product = productRows[0];

  if (!product) {
    return err("product not found", 404);
  }

  product.variants = sanitizeVariants(product.variants);
  product.variantCombinations = sanitizeVariantCombinations(
    product.variantCombinations,
    product.variants,
  );

  return publicJson(
    {
      product: withDisplayName(product),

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