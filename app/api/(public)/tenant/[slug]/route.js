import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { publicJson, err } from "@/api/_lib/helpers";
import { getPublicTenantBySlug } from "@/api/_lib/tenant";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { getActiveFeatures } from "@/lib/growth/features";
import { sanitizeVariants } from "@/lib/catalog/product-sync";
import { sanitizeVariantCombinations } from "@/lib/catalog/variant-combinations";
import { getStoreGoogleRatingSafe } from "@/lib/core/google-places";
import { withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

/** GET /api/tenant/:slug - public storefront with categories + products. */
export async function GET(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { slug } = await params;

  const tenant = await getPublicTenantBySlug(db, slug);

  if (!tenant) {
    return err("tenant not found", 404);
  }

  /*
   * Platform access control: a suspended store's storefront is closed,
   * not 404. The client renders a "temporarily unavailable" screen.
   */
  const suspended = await tenantSuspendedGuard(tenant.id);

  if (suspended) return suspended;

  // Resolve Google Places rating if the tenant has a location pin.
  let googleRating = null;
  if (tenant.location && tenant.location.latitude !== undefined) {
    googleRating = await getStoreGoogleRatingSafe({
      latitude: tenant.location.latitude,
      longitude: tenant.location.longitude,
      name: tenant.name,
      address: tenant.address,
    });
  }

  /*
   * Authoritative feature set for the storefront. The storefront renders
   * sections (wallet, membership, coupons, resources, ...) from the
   * same entitlement list the dashboard uses, so a feature that is not
   * active can never leak a working entry point. Resolved from the
   * feature activations rather than the (possibly stale) cached mirror.
   */
  const enabledModules = await getActiveFeatures(tenant.id);

  const { rows: categories } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        name,
        "orderIndex" AS "order",
        icon,
        "customFlags"
      FROM categories
      WHERE "tenantId"=$1
      ORDER BY "orderIndex"
    `,
    [tenant.id],
  );

  const { rows: products } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        "categoryId",
        "outletId",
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
        "stockQty"
      FROM products
      WHERE "tenantId"=$1
    `,
    [tenant.id],
  );

  /*
   * Active outlets for the storefront selector (empty on single-
   * outlet businesses - no selector is rendered then).
   */
  const { rows: outlets } = await db.query(
    `
      SELECT id, name, slug, address, phone
      FROM outlets
      WHERE "tenantId" = $1 AND "isActive" = true
      ORDER BY "orderIndex", name
    `,
    [tenant.id],
  );

  return publicJson(
    {
      tenant: { ...tenant, enabledModules, googleRating },
      outlets,
      categories: withDisplayNames(categories),
      products: withDisplayNames(products.map((product) => {
        const normalizedVariants = sanitizeVariants(product.variants);

        return {
          ...product,
          variants: normalizedVariants,
          variantCombinations: sanitizeVariantCombinations(
            product.variantCombinations,
            normalizedVariants,
          ),
        };
      })),
    },
    60,
  );
}