import { derivedSkuSql } from "@/lib/catalog/sku-sql";
import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { sanitizeVariants } from "@/lib/catalog/product-sync";
import { sanitizeVariantCombinations } from "@/lib/catalog/variant-combinations";
import { withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

/**
 * GET /api/tenant/:slug/products - the paginated public catalogue.
 *
 * The storefront home used to ship every product in one payload, which is
 * fine for a bakery and hopeless for a store with thousands of lines. The
 * dedicated shop page reads from here instead, so the database does the
 * filtering, sorting and slicing.
 *
 * Query: page, limit, q, categoryId, minPrice, maxPrice, inStock, sort,
 *        ids (comma list), exclude (comma list).
 *
 * Only available products are returned, matching what the storefront has
 * always shown - `available IS NOT false` keeps null (untracked) products in.
 */

const SORTS = {
  featured: "p.name ASC",
  name: "p.name ASC",
  "price-asc": 'COALESCE(p."discountPrice", p.price) ASC',
  "price-desc": 'COALESCE(p."discountPrice", p.price) DESC',
  rating: "p.rating DESC NULLS LAST",
};

function clampInt(value, min, max, fallback) {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isFinite(parsed)) return fallback;

  return Math.min(Math.max(parsed, min), max);
}

function numberParam(value) {
  if (value === null || value === "") return null;

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function csv(value) {
  return String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export async function GET(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();

    const { slug } = await params;

    const { searchParams } = new URL(request.url);

    const { rows: tenantRows } = await db.query(
      `SELECT id, template, industry, "storefrontSettings" FROM tenants WHERE slug = $1 LIMIT 1`,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("Store not found", 404);
    }

    const suspended = await tenantSuspendedGuard(tenant.id);

    if (suspended) return suspended;

    /*
     * Product-label filter (`label=veg|nonveg|men|women`), resolved
     * against the store's label kind. The predicates mirror
     * normalizeProductValue() (lib/catalog/product-types.js) exactly, so this
     * list agrees with every client-side filter: anything that isn't the
     * opposite value normalizes to the neutral fallback (veg / unisex),
     * legacy "non-veg" spellings count as nonveg, and gender labels
     * match unisex items on both chips.
     */
    const productLabel = resolveProductLabel(tenant);

    const labelValue = (searchParams.get("label") || "").trim().toLowerCase();

    const labelMatches =
      labelValue && productLabel.values.includes(labelValue);

    const page = clampInt(searchParams.get("page"), 1, 100000, 1);
    const limit = clampInt(searchParams.get("limit"), 1, 48, 24);
    const offset = (page - 1) * limit;

    const term = (searchParams.get("q") || "").trim();
    const categoryId = searchParams.get("categoryId") || null;
    const minPrice = numberParam(searchParams.get("minPrice"));
    const maxPrice = numberParam(searchParams.get("maxPrice"));
    const inStock = searchParams.get("inStock") === "true";
    const ids = csv(searchParams.get("ids"));
    const exclude = csv(searchParams.get("exclude"));
    const orderBy = SORTS[searchParams.get("sort")] || SORTS.featured;

    const conditions = ['p."tenantId" = $1', 'p."available" IS NOT false'];
    const values = [tenant.id];

    if (categoryId) {
      values.push(categoryId);
      conditions.push(`p."categoryId" = $${values.length}`);
    }

    if (term) {
      values.push(`%${term}%`);
      const like = `$${values.length}`;
      const alternatives = [`p.name ILIKE ${like}`, `p.description ILIKE ${like}`, `p.sku ILIKE ${like}`];

      /* The code printed on labels (CLO-CLAS-12) when the product has no SKU of its own. */
      const code = term.toLowerCase().replace(/[^a-z0-9]/g, "");

      if (code.length >= 3) {
        values.push(`%${code}%`);
        alternatives.push(`(COALESCE(p.sku, '') = '' AND ${derivedSkuSql("p")} LIKE $${values.length})`);
      }

      conditions.push(`(${alternatives.join(" OR ")})`);
    }

    if (minPrice !== null) {
      values.push(minPrice);
      conditions.push(
        `COALESCE(p."discountPrice", p.price) >= $${values.length}`,
      );
    }

    if (maxPrice !== null) {
      values.push(maxPrice);
      conditions.push(
        `COALESCE(p."discountPrice", p.price) <= $${values.length}`,
      );
    }

    if (inStock) {
      conditions.push('(p."stockQty" IS NULL OR p."stockQty" > 0)');
    }

    if (ids.length) {
      values.push(ids);
      conditions.push(`p.id = ANY($${values.length}::text[])`);
    }

    if (labelMatches) {
      const normalized = `LOWER(REPLACE(REPLACE(TRIM(p.diet), ' ', ''), '-', ''))`;

      if (productLabel.kind === "gender") {
        /* Anything but the opposite value (unisex, NULL, legacy rows). */
        conditions.push(
          labelValue === "men"
            ? `LOWER(TRIM(p.diet)) IS DISTINCT FROM 'women'`
            : `LOWER(TRIM(p.diet)) IS DISTINCT FROM 'men'`,
        );
      } else if (labelValue === "nonveg") {
        conditions.push(`COALESCE(${normalized}, '') = 'nonveg'`);
      } else {
        conditions.push(`COALESCE(${normalized}, '') <> 'nonveg'`);
      }
    }

    if (exclude.length) {
      values.push(exclude);
      conditions.push(`NOT (p.id = ANY($${values.length}::text[]))`);
    }

    const where = conditions.join(" AND ");

    const { rows: countRows } = await db.query(
      `SELECT COUNT(*)::int AS total FROM products p WHERE ${where}`,
      values,
    );

    const total = countRows[0]?.total || 0;

    const queryValues = [...values, limit, offset];

    const { rows: products } = await db.query(
      `
        SELECT
          p.id,
          p."tenantId",
          p."categoryId",
          p."outletId",
          p.name,
          p.slug,
          p.description,
          p.images,
          p.price,
          p."discountPrice",
          p.rating,
          p.badges,
          p.available,
          p.diet,
          p."allowCakeMessage",
          p.variants,
          p."variantCombinations",
          p."variantPricingMode",
          p.addons,
          p."stockQty"
        FROM products p
        WHERE ${where}
        ORDER BY ${orderBy}
        LIMIT $${queryValues.length - 1} OFFSET $${queryValues.length}
      `,
      queryValues,
    );

    const { rows: categories } = await db.query(
      `
        SELECT id, name, "orderIndex" AS "order", icon
        FROM categories
        WHERE "tenantId"=$1
        ORDER BY "orderIndex"
      `,
      [tenant.id],
    );

    return json({
      products: withDisplayNames(products.map((product) => {
        const variants = sanitizeVariants(product.variants);

        return {
          ...product,
          variants,
          variantCombinations: sanitizeVariantCombinations(
            product.variantCombinations,
            variants,
          ),
        };
      })),
      categories: withDisplayNames(categories),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      limit,
      /*
       * Enough of the tenant for a client that only fetches this list
       * (shop, wishlist) to resolve the product label and render the
       * filter chips and markers without pulling the whole catalogue.
       */
      tenant: {
        template: tenant.template,
        industry: tenant.industry,
        storefrontSettings: tenant.storefrontSettings,
      },
    });
  } catch (error) {
    console.error("Public products error:", error);

    return err("Failed to load products", 500);
  }
}
