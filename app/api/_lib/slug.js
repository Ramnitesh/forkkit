/**
 * Shared storefront-slug helpers used by signup, /check-slug and
 * business settings. (Previously only defined inside
 * app/api/[[...path]]/route.js.)
 */

export const RESERVED_SLUGS = [
  "shop",
  "store",
  "hotel",
  "saloon",
  "salon",
  "restaurant",
  "cafe",
  "bakery",
  "food",
  "foods",
  "tiffin",
  "kitchen",
  "cloudkitchen",
  "market",
  "freshmarket",
  "business",
  "businesses",
  "company",
  "admin",
  "administrator",
  "login",
  "signup",
  "signin",
  "register",
  "account",
  "user",
  "users",
  "api",
  "www",
  "mail",
  "support",
  "help",
  "contact",
  "about",
  "home",
  "product",
  "products",
  "category",
  "categories",
  "checkout",
  "cart",
  "order",
  "orders",
  "payment",
  "payments",
  "dashboard",
  "settings",
  "profile",
  "test",
  "demo",
  "dev",
  "development",
  "staging",
  "app",
  "indocia",
];

export function normalizeSlug(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function isReservedSlug(slug) {
  return RESERVED_SLUGS.includes(slug);
}

export async function checkSlug(db, slug, currentTenantId = null) {
  const normalizedSlug = normalizeSlug(slug);

  if (!normalizedSlug) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "Slug is required",
    };
  }

  if (normalizedSlug.length < 3) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "Slug must be at least 3 characters",
    };
  }

  if (isReservedSlug(normalizedSlug)) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "This name is reserved. Please choose another name.",
    };
  }

  const { rows } = await db.query(
    `
      SELECT id
      FROM tenants
      WHERE slug = $1
        AND ($2::text IS NULL OR id <> $2)
      LIMIT 1
    `,
    [normalizedSlug, currentTenantId],
  );

  if (rows.length) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "This storefront name is already taken",
    };
  }

  return {
    available: true,
    slug: normalizedSlug,
    error: null,
  };
}