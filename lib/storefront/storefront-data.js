import { cache } from "react";

import { getPublicTenantBySlug } from "@/api/_lib/tenant";
import { getActiveFeatures } from "@/lib/growth/features";
import { getDb } from "@/lib/core/mongodb";
import { getTenantAccess } from "@/lib/auth/tenant-access";
import { getStoreGoogleRatingSafe } from "@/lib/core/google-places";
import { withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

/*
 * Server-side equivalents of the public storefront API payloads.
 *
 * These exist so a storefront page can be rendered with real content on the
 * server, instead of shipping an empty skeleton that only becomes useful
 * after JavaScript runs. The payload shapes intentionally match the public
 * endpoints so the existing client templates can hydrate from them unchanged.
 */

async function tenantOrNull(slug) {
  if (!slug) return null;

  try {
    const db = getDb();
    const tenant = await getPublicTenantBySlug(db, slug);

    if (!tenant) return null;

    const access = await getTenantAccess(tenant.id);

    if (access.status === "suspended") return null;

    return { ...tenant, enabledModules: await getActiveFeatures(tenant.id) };
  } catch (error) {
    console.error("Storefront tenant load error:", error);
    return null;
  }
}

export const getPublicTenant = cache(tenantOrNull);

export const getStorefrontData = cache(async (slug) => {
  const tenant = await getPublicTenant(slug);

  if (!tenant) return null;

  try {
    const db = getDb();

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
          addons,
          "stockQty"
        FROM products
        WHERE "tenantId"=$1
      `,
      [tenant.id],
    );

    const { rows: outlets } = await db.query(
      `
        SELECT id, name, slug, address, phone
        FROM outlets
        WHERE "tenantId" = $1 AND "isActive" = true
        ORDER BY "orderIndex", name
      `,
      [tenant.id],
    );

    return {
      tenant: { ...tenant, googleRating },
      categories: withDisplayNames(categories),
      products: withDisplayNames(products),
      outlets,
    };
  } catch (error) {
    console.error("Storefront data load error:", error);
    return null;
  }
});

export const getStorefrontProduct = cache(async (slug, id) => {
  const tenant = await getPublicTenant(slug);

  if (!tenant || !id) return null;

  try {
    const db = getDb();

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

    if (!product) return null;

    return {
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
    };
  } catch (error) {
    console.error("Storefront product load error:", error);
    return null;
  }
});
