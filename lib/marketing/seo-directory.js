import { getDb } from "@/lib/core/mongodb";
import { productRef } from "@/lib/catalog/product-slug";
import { isPublicTenantSlug, PUBLIC_TENANT_SLUGS } from "@/lib/storefront/public-tenants";

export function humanizeRef(ref) {
  const raw = String(ref || "")
    .trim()
    .replace(/-+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return raw || "Products";
}

export function firstImage(images) {
  if (Array.isArray(images) && images.length) return String(images[0]);

  if (typeof images === "string" && images.trim()) {
    try {
      const parsed = JSON.parse(images);
      if (Array.isArray(parsed) && parsed.length) return String(parsed[0]);
    } catch {}
    if (images.startsWith("http")) return images;
  }

  return null;
}

export function formatPrice(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function storeProductUrl(product, tenantSlug) {
  return `https://${tenantSlug}.indocia.in/product/${productRef(product)}`;
}

export async function loadStoreProfile(slug) {
  if (!isPublicTenantSlug(slug)) return null;

  try {
    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT
          id, slug, name, tagline, "seoTitle", "seoDesc", logo, banner,
          industry, "socialLinks"
        FROM tenants
        WHERE slug = $1
          AND slug = ANY($2::text[])
          AND COALESCE(status, 'active') <> 'suspended'
        LIMIT 1
      `,
      [slug, PUBLIC_TENANT_SLUGS],
    );

    if (!rows.length) return null;

    const tenant = rows[0];

    const productResult = await db.query(
      `
        SELECT "tenantId", id, slug, name, description, images, price, "discountPrice"
        FROM products
        WHERE "tenantId" = $1
          AND "available" IS NOT false
        ORDER BY name ASC, slug ASC
        LIMIT 50
      `,
      [tenant.id],
    );

    return { ...tenant, products: productResult.rows };
  } catch (error) {
    console.error("Store profile query error:", error);
    return null;
  }
}

export async function loadStoreProduct(tenantSlug, productSlug) {
  if (!isPublicTenantSlug(tenantSlug)) return null;

  try {
    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT
          t.slug AS "tenantSlug",
          t.name AS "tenantName",
          t.tagline,
          t.industry,
          t.logo,
          p."tenantId",
          p.id,
          p.slug,
          p.name,
          p.description,
          p.images,
          p.price,
          p."discountPrice",
          p.rating,
          p.available,
          p."stockQty",
          p."slugAliases"
        FROM tenants t
        JOIN products p ON p."tenantId" = t.id
        WHERE t.slug = $1
          AND t.slug = ANY($3::text[])
          AND (p.slug = $2 OR p.id = $2 OR p."slugAliases" ? $2)
          AND COALESCE(t.status, 'active') <> 'suspended'
          AND p."available" IS NOT false
        ORDER BY (p.slug = $2) DESC
        LIMIT 1
      `,
      [tenantSlug, productSlug, PUBLIC_TENANT_SLUGS],
    );

    return rows[0] || null;
  } catch (error) {
    console.error("Store product query error:", error);
    return null;
  }
}

export async function loadProductMatches(slug) {
  try {
    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT
          p."tenantId", p.id, p.slug, p.name, p.description, p.images, p.price,
          p."discountPrice", p."slugAliases",
          t.slug AS "tenantSlug", t.name AS "tenantName"
        FROM products p
        JOIN tenants t ON t.id = p."tenantId"
        WHERE (p.slug = $1 OR p."slugAliases" ? $1)
          AND COALESCE(t.status, 'active') <> 'suspended'
          AND p."available" IS NOT false
          AND t.slug IS NOT NULL
          AND TRIM(t.slug) <> ''
          AND t.slug = ANY($2::text[])
        ORDER BY t.name ASC
        LIMIT 50
      `,
      [slug, PUBLIC_TENANT_SLUGS],
    );

    return rows;
  } catch (error) {
    console.error("Product discovery query error:", error);
    return [];
  }
}

export async function loadProductIndex() {
  try {
    const db = getDb();

    const { rows } = await db.query(`
      SELECT
        p.slug,
        MIN(p.name) AS name,
        COUNT(DISTINCT p."tenantId")::int AS "storeCount"
      FROM products p
      JOIN tenants t ON t.id = p."tenantId"
      WHERE COALESCE(t.status, 'active') <> 'suspended'
        AND p."available" IS NOT false
        AND t.slug IS NOT NULL
        AND TRIM(t.slug) <> ''
        AND p.slug IS NOT NULL
        AND TRIM(p.slug) <> ''
        AND t.slug = ANY($1::text[])
      GROUP BY p.slug
      ORDER BY MIN(p.name) ASC
      LIMIT 500
    `, [PUBLIC_TENANT_SLUGS]);

    return rows;
  } catch (error) {
    console.error("Product index query error:", error);
    return [];
  }
}

export async function loadSearchResults(query) {
  const term = String(query || "").trim().slice(0, 80);

  if (term.length < 2) return { stores: [], products: [] };

  const pattern = `%${term}%`;

  try {
    const db = getDb();

    const storeResult = await db.query(
      `
        SELECT slug, name, tagline, industry
        FROM tenants
        WHERE COALESCE(status, 'active') <> 'suspended'
          AND slug IS NOT NULL
          AND TRIM(slug) <> ''
          AND (name ILIKE $1 OR tagline ILIKE $1 OR slug ILIKE $1 OR industry ILIKE $1)
          AND slug = ANY($2::text[])
        ORDER BY name ASC
        LIMIT 12
      `,
      [pattern, PUBLIC_TENANT_SLUGS],
    );

    const productResult = await db.query(
      `
        SELECT
          p.slug, p.name, p.price,
          t.slug AS "tenantSlug", t.name AS "tenantName"
        FROM products p
        JOIN tenants t ON t.id = p."tenantId"
        WHERE COALESCE(t.status, 'active') <> 'suspended'
          AND p."available" IS NOT false
          AND t.slug IS NOT NULL
          AND TRIM(t.slug) <> ''
          AND p.slug IS NOT NULL
          AND TRIM(p.slug) <> ''
          AND (p.name ILIKE $1 OR p.description ILIKE $1)
          AND t.slug = ANY($2::text[])
        ORDER BY p.name ASC
        LIMIT 24
      `,
      [pattern, PUBLIC_TENANT_SLUGS],
    );

    return { stores: storeResult.rows, products: productResult.rows };
  } catch (error) {
    console.error("Search query error:", error);
    return { stores: [], products: [] };
  }
}
