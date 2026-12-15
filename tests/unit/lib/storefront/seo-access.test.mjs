import test from "node:test";
import assert from "node:assert/strict";

import {
  hasSeoAccess,
  parseGoogleVerification,
  seoEnabledSql,
  storeRobotsTxt,
  storeSitemapXml,
} from "../../../../lib/storefront/seo-access.mjs";

test("only stores with the SEO feature, or demo stores, are listed", () => {
  assert.equal(hasSeoAccess({ enabledModules: ["seo"] }), true);
  assert.equal(hasSeoAccess({ enabledModules: ["customers"] }), false);
  assert.equal(hasSeoAccess({ enabledModules: [] }, true), true);
  assert.equal(hasSeoAccess(null, true), false);
});

test("the SQL form checks expiry and the platform switch", () => {
  const sql = seoEnabledSql("t", "$1", "$2");

  assert.match(sql, /t\.slug = ANY\(\$1::text\[\]\)/);
  assert.match(sql, /fa\."expiresAt" > \$2/);
  assert.match(sql, /f\.status <> 'disabled'/);
});

test("a verification code is read from the whole tag or on its own", () => {
  const code = "abc123_DEF-456ghi";

  assert.equal(parseGoogleVerification(`<meta name="google-site-verification" content="${code}" />`), code);
  assert.equal(parseGoogleVerification(` ${code} `), code);
  assert.equal(parseGoogleVerification(""), "");
  assert.equal(parseGoogleVerification('"><script>alert(1)</script>'), null);
});

test("a store sitemap lists the home page, products and web images", () => {
  const xml = storeSitemapXml("https://shop.indocia.in", [
    { id: "p1", slug: "tea", images: ["https://cdn.test/a.jpg?x=1&y=2", "data:image/png;base64,AAA"] },
    { id: "p2", slug: null, images: null },
  ]);

  assert.match(xml, /<loc>https:\/\/shop\.indocia\.in<\/loc>/);
  assert.match(xml, /\/product\/tea<\/loc>/);
  assert.match(xml, /\/product\/p2<\/loc>/);
  assert.match(xml, /a\.jpg\?x=1&amp;y=2/);
  assert.doesNotMatch(xml, /data:image/);
});

test("robots.txt names a sitemap only when SEO is on", () => {
  assert.match(storeRobotsTxt("https://shop.indocia.in", true), /Sitemap: https:\/\/shop\.indocia\.in\/sitemap\.xml/);
  assert.doesNotMatch(storeRobotsTxt("https://shop.indocia.in", false), /Sitemap/);
  assert.match(storeRobotsTxt("https://shop.indocia.in", false), /Allow: \//);
});
