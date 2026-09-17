import { getDb } from "@/lib/mongodb";

const ROOT_DOMAIN = "https://indocia.in";

export default async function sitemap() {
  try {
    const db = getDb();

    /*
     * Get all tenants that have a valid public slug.
     *
     * We intentionally do not call ensureSchema() here.
     * Sitemap requests can happen frequently from search engines,
     * so we should keep this lightweight.
     */
    const result = await db.query(`
      SELECT
        slug,
        "seoTitle",
        "seoDesc"
      FROM tenants
      WHERE slug IS NOT NULL
        AND TRIM(slug) <> ''
      ORDER BY slug ASC
    `);

    /*
     * Main Indocia website.
     */
    const urls = [
      {
        url: ROOT_DOMAIN,
        changeFrequency: "weekly",
        priority: 1,
      },
    ];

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

      urls.push({
        url: `https://${slug}.indocia.in`,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }

    return urls;
  } catch (error) {
    console.error("Sitemap generation error:", error);

    /*
     * Keep the sitemap functional even if the tenant query
     * temporarily fails.
     */
    return [
      {
        url: ROOT_DOMAIN,
        changeFrequency: "weekly",
        priority: 1,
      },
    ];
  }
}
