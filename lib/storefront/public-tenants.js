import { getDemoSlugs } from "@/lib/storefront/demo-fallbacks";

/*
 * Root-domain discovery is limited to the curated demo storefronts.
 *
 * Real tenants still have a public storefront at <slug>.indocia.in (that is
 * how their customers browse and order), but Indocia's own directories,
 * search, hub pages and sitemap must not enumerate them. Keeping the list in
 * one place means those surfaces cannot drift apart.
 */
export const PUBLIC_TENANT_SLUGS = Object.freeze(
  [...new Set(getDemoSlugs("home"))].filter(Boolean),
);

const PUBLIC_SLUG_SET = new Set(PUBLIC_TENANT_SLUGS);

export function isPublicTenantSlug(slug) {
  return (
    typeof slug === "string" &&
    PUBLIC_SLUG_SET.has(slug.trim().toLowerCase())
  );
}
