import { getDb } from "@/lib/core/mongodb";
import { storeOrigin } from "@/lib/marketing/product-seo";
import { isPublicTenantSlug } from "@/lib/storefront/public-tenants";
import { getPublicTenant } from "@/lib/storefront/storefront-data";
import { hasSeoAccess, storeSitemapXml } from "@/lib/storefront/seo-access.mjs";

export const dynamic = "force-dynamic";

/** <slug>.indocia.in/sitemap.xml, the address an owner gives Search Console. */
export async function GET(_request, { params }) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);

  if (!hasSeoAccess(tenant, isPublicTenantSlug(slug))) {
    return new Response("Not found", { status: 404 });
  }

  const { rows: products } = await getDb().query(
    `
      SELECT id, slug, images
      FROM products
      WHERE "tenantId" = $1
        AND "available" IS NOT false
      ORDER BY slug ASC
      LIMIT 5000
    `,
    [tenant.id],
  );

  return new Response(storeSitemapXml(storeOrigin(tenant.slug), products), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
