/**
 * Shared tenant queries used by public storefront and private business
 * routes. (Previously duplicated across app/api/[[...path]]/route.js,
 * business/me and business/dashboard.)
 */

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
        phone,
        email AS "businessEmail",
        address,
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
        "orderStatusSettings"
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] || null;
}

/**
 * Public storefront payload for `/api/tenant/:slug` - the tenant row plus its
 * current plan name (falls back to "Starter").
 *
 * `storefrontPro` is the public mirror of lib/subscription.js →
 * tenantHasStorefrontPro: true when the Storefront Pro feature row is
 * active (paid base plan), with a legacy fallback to the effective
 * subscription for tenants who paid before the feature existed. The
 * storefront uses it to pick the paid template and the SEO title; it is
 * computed in SQL here so the public path stays a single cheap query
 * with no module imports.
 *
 * Also returns `status` / `suspensionReason` so callers can tell "no such
 * store" (404) apart from "suspended by the platform" (403) - see
 * lib/tenant-access.js.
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
      t.phone,
      t.email,
      t.address,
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
      t.status,
      t."suspensionReason",

      CASE
        WHEN s.status = 'active'
          AND sp.active = TRUE
          AND (
            s."expiresAt" IS NULL
            OR s."expiresAt"::timestamptz > NOW()
          )
        THEN sp.name
        ELSE 'Starter'
      END AS "planName",

      /*
       * Effective plan slug, mirroring the planName CASE above. The
       * storefront reads it to gate plan-bundled features (bookings ship
       * with Growth - see lib/record-access.js). Falls back to 'free'.
       */
      CASE
        WHEN s.status = 'active'
          AND sp.active = TRUE
          AND (
            s."expiresAt" IS NULL
            OR s."expiresAt"::timestamptz > NOW()
          )
        THEN COALESCE(sp.slug, 'free')
        ELSE 'free'
      END AS "planSlug",

      /*
       * Storefront Pro mirrors lib/subscription.js → tenantHasStorefrontPro:
       * once a feature row exists it is the live entitlement (a tenant can
       * turn the base plan off and an admin can revoke it - both read as
       * not-Pro here even while the paid subscription row stays on record).
       * Tenants with no row yet fall back to the paid-subscription check so
       * nothing flips off mid-migration.
       */
      CASE
        WHEN fa.id IS NOT NULL THEN (
          fa.status = 'active'
          AND (
            fa."expiresAt" IS NULL
            OR fa."expiresAt"::timestamptz > NOW()
          )
        )
        WHEN s.status = 'active'
          AND sp.active = TRUE
          AND (
            s."expiresAt" IS NULL
            OR s."expiresAt"::timestamptz > NOW()
          )
          AND COALESCE(sp.price, 0) > 0
        THEN TRUE
        ELSE FALSE
      END AS "storefrontPro"

    FROM tenants t

    LEFT JOIN LATERAL (
      SELECT
        s.*
      FROM subscriptions s
      WHERE s."tenantId" = t.id
      ORDER BY s."createdAt" DESC NULLS LAST
      LIMIT 1
    ) s ON TRUE

    LEFT JOIN subscription_plans sp
      ON sp.id = s."planId"

    LEFT JOIN LATERAL (
      SELECT
        fa.id,
        fa.status,
        fa."expiresAt"
      FROM feature_activations fa
      WHERE fa."tenantId" = t.id
        AND fa."featureKey" = 'storefrontPro'
      LIMIT 1
    ) fa ON TRUE

    WHERE t.slug = $1
  `,
    [slug],
  );

  return rows[0] || null;
}
