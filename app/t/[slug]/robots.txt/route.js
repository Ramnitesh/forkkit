import { storeOrigin } from "@/lib/marketing/product-seo";
import { isPublicTenantSlug } from "@/lib/storefront/public-tenants";
import { getPublicTenant } from "@/lib/storefront/storefront-data";
import { hasSeoAccess, storeRobotsTxt } from "@/lib/storefront/seo-access.mjs";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  const seoEnabled = hasSeoAccess(tenant, isPublicTenantSlug(slug));

  return new Response(storeRobotsTxt(storeOrigin(tenant?.slug || slug), seoEnabled), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
