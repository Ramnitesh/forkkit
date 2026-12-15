/*
 * A store's search settings. Title and description live on `tenants`; the
 * Google verification code has its own table (migrations/0007).
 */
import { getDb } from "@/lib/core/mongodb";

/** Never throws: a missing code must not break the storefront's metadata. */
export async function getGoogleVerification(tenantId) {
  try {
    const { rows } = await getDb().query(
      `SELECT "googleVerification" FROM tenant_seo_settings WHERE "tenantId" = $1`,
      [tenantId],
    );

    return rows[0]?.googleVerification || null;
  } catch (error) {
    console.error("SEO verification load error:", error);
    return null;
  }
}

export async function getSeoSettings(tenantId) {
  const { rows } = await getDb().query(
    `SELECT slug, name, tagline, "seoTitle", "seoDesc" FROM tenants WHERE id = $1`,
    [tenantId],
  );

  const tenant = rows[0];

  if (!tenant) return null;

  return {
    slug: tenant.slug,
    name: tenant.name,
    tagline: tenant.tagline || "",
    seoTitle: tenant.seoTitle || "",
    seoDesc: tenant.seoDesc || "",
    googleVerification: (await getGoogleVerification(tenantId)) || "",
  };
}

export async function saveSeoSettings(tenantId, { seoTitle, seoDesc, googleVerification }) {
  const db = getDb();

  await db.query(`UPDATE tenants SET "seoTitle" = $2, "seoDesc" = $3 WHERE id = $1`, [
    tenantId,
    seoTitle || null,
    seoDesc || null,
  ]);

  await db.query(
    `
      INSERT INTO tenant_seo_settings ("tenantId", "googleVerification", "updatedAt")
      VALUES ($1, $2, $3)
      ON CONFLICT ("tenantId")
      DO UPDATE SET "googleVerification" = $2, "updatedAt" = $3
    `,
    [tenantId, googleVerification || null, new Date().toISOString()],
  );
}
