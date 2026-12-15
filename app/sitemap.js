import { getDb, ensureSchema } from "@/lib/core/mongodb";
import {
  ROOT_DOMAIN,
  staticMarketingPaths,
  industryPathList,
} from "@/lib/marketing/seo";
import { INDUSTRIES_WITH_CITIES } from "@/lib/business/industries";
import { CITIES } from "@/lib/marketing/cities";
import { getAllPosts } from "@/lib/marketing/blog";
import {
  isPublicTenantSlug,
  PUBLIC_TENANT_SLUGS,
} from "@/lib/storefront/public-tenants";
import { seoEnabledSql } from "@/lib/storefront/seo-access.mjs";

/* Rebuilt hourly, so turning the SEO feature on or off needs no deploy. */
export const revalidate = 3600;

function pathEntry(path, priority = 0.7, changeFrequency = "monthly") {
  return {
    url: path === "/" ? ROOT_DOMAIN : `${ROOT_DOMAIN}${path}`,
    changeFrequency,
    priority,
  };
}

/*
 * Every static marketing page. Kept outside the tenant query so the
 * core pages stay in the sitemap even if the database is unreachable
 * during the build.
 */
function staticEntries() {
  const entries = staticMarketingPaths().map((entry) =>
    pathEntry(entry.path, entry.priority, entry.changeFrequency)
  );

  for (const entry of industryPathList()) {
    entries.push(pathEntry(entry.path, entry.priority, entry.changeFrequency));
  }

  /*
   * City landing pages: /bakery/delhi, /salon/mumbai, ...
   */
  for (const industry of INDUSTRIES_WITH_CITIES) {
    for (const city of CITIES) {
      entries.push(
        pathEntry(`/${industry.slug}/${city.slug}`, 0.6, "monthly")
      );
    }
  }

  /*
   * Blog posts.
   */
  for (const post of getAllPosts()) {
    entries.push(pathEntry(`/blog/${post.slug}`, 0.7, "yearly"));
  }

  return entries;
}

export default async function sitemap() {
  const entries = staticEntries();

  try {
    await ensureSchema();
  } catch (error) {
    console.error("Sitemap schema check error:", error);
  }

  try {
    const db = getDb();

    /*
     * Only stores with the SEO feature (and the demo stores) are listed.
     *
     * We intentionally do not call ensureSchema() here.
     * Sitemap requests can happen frequently from search engines,
     * so we should keep this lightweight.
     */
    const result = await db.query(
      `
        SELECT
          t.slug
        FROM tenants t
        WHERE t.slug IS NOT NULL
          AND TRIM(t.slug) <> ''
          AND COALESCE(t.status, 'active') <> 'suspended'
          AND ${seoEnabledSql("t", "$1", "$2")}
        ORDER BY t.slug ASC
      `,
      [PUBLIC_TENANT_SLUGS, new Date().toISOString()],
    );

    /*
     * Tenant storefront URLs.
     *
     * Example:
     * https://sunrisecafe.indocia.in
     */
    for (const tenant of result.rows) {
      const slug = String(tenant.slug || "")
        .trim()
        .toLowerCase();

      /*
       * Extra safety against malformed slugs.
       */
      if (!/^[a-z0-9-]{3,40}$/.test(slug)) {
        continue;
      }

      entries.push({
        url: `https://${slug}.indocia.in`,
        changeFrequency: "weekly",
        priority: 0.8,
      });

      // Root-domain store profiles are demo-only; real storefronts live on
      // their own subdomain and are indexed there.
      if (isPublicTenantSlug(slug)) {
        entries.push({
          url: `${ROOT_DOMAIN}/stores/${slug}`,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    }
  } catch (error) {
    /*
     * Keep the sitemap functional even if the tenant query
     * temporarily fails - static marketing pages are already included.
     */
    console.error("Sitemap tenant query error:", error);
  }

  const productHubSlugs = new Set();
  const cityProductRefs = [];

  try {
    const db = getDb();

    const result = await db.query(
      `
      SELECT
        t.slug AS "tenantSlug",
        p.slug,
        p.id
      FROM products p
      JOIN tenants t ON t.id = p."tenantId"
      WHERE t.slug IS NOT NULL
        AND TRIM(t.slug) <> ''
        AND COALESCE(t.status, 'active') <> 'suspended'
        AND p."available" IS NOT false
        AND p.slug IS NOT NULL
        AND TRIM(p.slug) <> ''
        AND ${seoEnabledSql("t", "$1", "$2")}
      ORDER BY t.slug ASC, p.slug ASC
      LIMIT 20000
    `,
      [PUBLIC_TENANT_SLUGS, new Date().toISOString()],
    );

    for (const product of result.rows) {
      const tenantSlug = String(product.tenantSlug || "")
        .trim()
        .toLowerCase();

      const ref = String(product.slug || "").trim();

      if (!/^[a-z0-9-]{3,40}$/.test(tenantSlug) || !ref) continue;

      entries.push({
        url: `https://${tenantSlug}.indocia.in/product/${encodeURIComponent(ref)}`,
        changeFrequency: "weekly",
        priority: 0.6,
      });

      // Root-domain product pages are demo-only. Real tenant products stay
      // indexed on the tenant's own subdomain.
      if (!isPublicTenantSlug(tenantSlug)) continue;

      entries.push({
        url: `${ROOT_DOMAIN}/stores/${tenantSlug}/products/${encodeURIComponent(ref)}`,
        changeFrequency: "weekly",
        priority: 0.7,
      });

      if (/^[\p{L}\p{N}\s-]{2,80}$/u.test(ref) && !productHubSlugs.has(ref)) {
        productHubSlugs.add(ref);
        entries.push({
          url: `${ROOT_DOMAIN}/products/${encodeURIComponent(ref)}`,
          changeFrequency: "weekly",
          priority: 0.7,
        });

        if (cityProductRefs.length < 120) {
          cityProductRefs.push(ref);
        }
      }
    }

    for (const ref of cityProductRefs) {
      for (const city of CITIES) {
        entries.push({
          url: `${ROOT_DOMAIN}/products/${encodeURIComponent(ref)}/${city.slug}`,
          changeFrequency: "weekly",
          priority: 0.6,
        });
      }
    }
  } catch (error) {
    console.error("Sitemap product query error:", error);
  }

  return entries;
}
