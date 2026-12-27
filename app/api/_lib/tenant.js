/**
 * Shared tenant queries used by public storefront and private business
 * routes. (Previously duplicated across app/api/[[...path]]/route.js,
 * business/me and business/dashboard.)
 */
import { withPublicLegalInfo } from "@/lib/storefront/public-legal";

export async function getTenantById(db, tenantId) {
  const { rows } = await db.query(
    `
      SELECT
        id,
        slug,
        name,
        tagline,
        logo,
        banner,
        "primaryColor",
        "accentColor",
        "bgTint",
        "whatsappNumber",
        "whatsappSettings",
        "teamSettings",
        "resourceSettings",
        phone,
        email AS "businessEmail",
        address,
        location,
        "businessHours",
        "deliveryFee",
        "minOrder",
        "prepTimeMins",
        "socialLinks",
        "seoTitle",
        "seoDesc",
        template,
        industry,
        "industrySetup",
        "storefrontSettings",
        "posSettings",
        "paymentSettings",
        "returnSettings",
        "orderStatusSettings",
        "deliverySettings"
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] || null;
}

/**
 * Public storefront payload for `/api/tenant/:slug` - the tenant row.
 *
 * Premium storefront and bookings access are resolved from feature
 * activations by the caller (`/api/tenant/:slug` adds `enabledModules`).
 * This keeps the public path a single cheap query with no module imports.
 *
 * Internal platform state (`status`, `suspensionReason`) is deliberately not
 * exposed here. Suspension is checked separately with `tenantSuspendedGuard`,
 * which re-reads access from the database and returns the 403 response.
 */
export async function getPublicTenantBySlug(db, slug) {
  const { rows } = await db.query(
    `
    SELECT
      t.id,
      t.slug,
      t.name,
      t.tagline,
      t.logo,
      t.banner,
      t."primaryColor",
      t."accentColor",
      t."bgTint",
      t."whatsappNumber",
      t."whatsappSettings",
      t."teamSettings",
      t."resourceSettings",
      t.phone,
      t.email,
      t.address,
      t.location,
      t."businessHours",
      t."deliveryFee",
      t."minOrder",
      t."prepTimeMins",
      t."socialLinks",
      t."seoTitle",
      t."seoDesc",
      t.template,
      t.industry,
      t."industrySetup",
      t."storefrontSettings",
      t."posSettings",
      t."paymentSettings",
      t."returnSettings",
      t."orderStatusSettings",
      t."deliverySettings",
      t."taxSettings"

    FROM tenants t
    WHERE t.slug = $1
  `,
    [slug],
  );

  return withPublicLegalInfo(rows[0] || null);
}
