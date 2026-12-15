/*
 * Who may be listed by search engines. A store needs the SEO feature; the demo
 * stores are the platform's own showcase and are always listed.
 * Used by the sitemaps, the storefront metadata and the product metadata.
 */
import { SEO_FEATURE_KEY } from "../business/modules.js";

export function hasSeoAccess(tenant, isDemoStore = false) {
  if (!tenant) return false;

  return isDemoStore || tenant.enabledModules?.includes(SEO_FEATURE_KEY) === true;
}

/*
 * SQL form of hasSeoAccess for queries over many stores. Expiry is checked here
 * because activations are only flipped to 'expired' when that tenant is read.
 *
 * `demoParam` is a text[] of demo slugs, `nowParam` the current ISO time.
 */
export function seoEnabledSql(tenantAlias, demoParam, nowParam) {
  return `(
    ${tenantAlias}.slug = ANY(${demoParam}::text[])
    OR EXISTS (
      SELECT 1
      FROM feature_activations fa
      JOIN features f ON f.key = fa."featureKey"
      WHERE fa."tenantId" = ${tenantAlias}.id
        AND fa."featureKey" = '${SEO_FEATURE_KEY}'
        AND fa.status = 'active'
        AND (fa."expiresAt" IS NULL OR fa."expiresAt" > ${nowParam})
        AND f.status <> 'disabled'
    )
  )`;
}

/*
 * Google Search Console gives a whole <meta> tag; owners paste either that or
 * just its content. Returns "" to clear, null when it is not a valid code.
 */
export function parseGoogleVerification(value) {
  const text = String(value || "").trim();

  if (!text) return "";

  const fromTag = text.match(/content\s*=\s*["']([^"']*)["']/i);
  const code = (fromTag ? fromTag[1] : text).trim();

  return /^[A-Za-z0-9_-]{10,100}$/.test(code) ? code : null;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* Only absolute web addresses belong in a sitemap; data: URLs do not. */
function imageUrls(images) {
  return (Array.isArray(images) ? images : [])
    .filter((image) => typeof image === "string" && /^https?:\/\//i.test(image))
    .slice(0, 5);
}

/** One store's own sitemap: its home page and its products. */
export function storeSitemapXml(origin, products) {
  const urls = [`<url><loc>${escapeXml(origin)}</loc></url>`];

  for (const product of products) {
    const ref = String(product.slug || product.id || "").trim();

    if (!ref) continue;

    const images = imageUrls(product.images)
      .map((url) => `<image:image><image:loc>${escapeXml(url)}</image:loc></image:image>`)
      .join("");

    urls.push(
      `<url><loc>${escapeXml(`${origin}/product/${encodeURIComponent(ref)}`)}</loc>${images}</url>`,
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join("\n")}
</urlset>
`;
}

/*
 * A store without SEO is still crawlable: a crawler has to fetch a page to see
 * that it says noindex. It is only not told about a sitemap.
 */
export function storeRobotsTxt(origin, seoEnabled) {
  const lines = ["User-agent: *", "Allow: /"];

  if (seoEnabled) lines.push("", `Sitemap: ${origin}/sitemap.xml`);

  return `${lines.join("\n")}\n`;
}
