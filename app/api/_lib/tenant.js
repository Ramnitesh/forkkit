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
        template
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] || null;
}

/**
 * Public storefront payload for `/api/tenant/:slug` — the tenant row plus its
 * current plan name (falls back to "Starter").
 *
 * Also returns `status` / `suspensionReason` so callers can tell "no such
 * store" (404) apart from "suspended by the platform" (403) — see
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

      CASE
        WHEN s.status = 'active'
          AND sp.active = TRUE
          AND (
            s."expiresAt" IS NULL
            OR s."expiresAt"::timestamptz > NOW()
          )
          AND COALESCE(sp.price, 0) > 0
        THEN TRUE
        ELSE FALSE
      END AS "isPaidPlan"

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

    WHERE t.slug = $1
  `,
    [slug],
  );

  return rows[0] || null;
}
