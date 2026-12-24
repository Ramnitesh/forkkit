import crypto from "crypto";

import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { readProductGst } from "@/lib/catalog/product-gst";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { hasPermission } from "@/lib/auth/permissions";
import { validateOutletForWrite } from "@/lib/business/outlets";
import { getImageLimit, getProductLimit } from "@/lib/growth/plan-limits";
import { normalizeBadges } from "@/lib/business/badges";
import { sanitizeVariants, sanitizeAddons } from "@/lib/catalog/product-sync";
import {
  MAX_VARIANT_GROUPS,
  sanitizeVariantDefinitions,
  sanitizeVariantCombinations,
  resolveVariantPricingMode,
  validateVariantCombinations,
} from "@/lib/catalog/variant-combinations";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { uniqueProductSlug } from "@/lib/catalog/product-slug";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { catalogName } from "@/lib/catalog/display-names";
import { withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

const jsonValue = (value) => JSON.stringify(value ?? []);

/*
 * `?view=pos`: what the register reads and nothing more. Only the first image
 * is ever shown, the register's search needs a description but not a long one,
 * and label/expiry data, ratings, badges and slugs are never used there.
 */
function slimForRegister(product) {
  const {
    tenantId: _tenantId,
    slug: _slug,
    rating: _rating,
    badges: _badges,
    manufacturingDate: _manufacturingDate,
    expiryDate: _expiryDate,
    labelConfig: _labelConfig,
    ...rest
  } = product;

  return {
    ...rest,
    images: Array.isArray(product.images) ? product.images.slice(0, 1) : product.images,
    description: product.description
      ? String(product.description).slice(0, 300)
      : product.description,
  };
}

export async function GET(request) {
  const { user, error } = await requirePermission(request, "products", "read");

  if (error) return error;
  try {
    await ensureSchema();
    const db = getDb();

    const { searchParams } = new URL(request.url);

    const outletFilter = searchParams.get("outletId") || null;
    const search = String(searchParams.get("search") || "").trim();
    const categoryId = String(searchParams.get("categoryId") || "").trim();
    const pageRaw = searchParams.get("page");
    const limitRaw = searchParams.get("limit");
    const paginated = pageRaw !== null || limitRaw !== null;
    const page = Math.max(1, Number.parseInt(pageRaw || "1", 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(limitRaw || "24", 10) || 24),
    );
    const offset = (page - 1) * limit;

    const enabledModules = await getTenantEnabledModules(user.tenantId);
    const hasProductBarcode =
      enabledModules.includes("productBarcode") ||
      hasPermission(user, "products", "edit") ||
      ["owner", "manager", "super_admin"].includes(
        String(user.role || "").toLowerCase(),
      );

    const where = [`"tenantId" = $1`];
    const params = [user.tenantId];

    params.push(outletFilter);
    where.push(`($${params.length}::text IS NULL OR "outletId" = $${params.length}::text OR "outletId" IS NULL)`);

    if (categoryId) {
      params.push(categoryId);
      where.push(`"categoryId" = $${params.length}`);
    }

    if (search) {
      params.push(`%${search}%`);
      where.push(`(name ILIKE $${params.length} OR COALESCE(description, '') ILIKE $${params.length} OR COALESCE(barcode, '') ILIKE $${params.length} OR COALESCE(sku, '') ILIKE $${params.length})`);
    }

    const whereSql = where.join(" AND ");

    const categoryQuery = db.query(
      `
        SELECT
          id,
          "tenantId",
          name,
          "orderIndex" AS "order",
          icon,
          "outletId",
          "customVariants",
          "customAddons",
          "customFlags"
        FROM categories
        WHERE "tenantId" = $1
        ORDER BY "orderIndex"
      `,
      [user.tenantId],
    );

    const productQuery = paginated
      ? (async () => {
          const countResult = await db.query(
            `SELECT COUNT(*)::int AS total FROM products WHERE ${whereSql}`,
            params,
          );
          const total = Number(countResult.rows[0]?.total || 0);
          const listParams = params.concat([limit, offset]);
          const listResult = await db.query(
            `
              SELECT
                id,
                "tenantId",
                "categoryId",
                "outletId",
                name,
                slug,
                description,
                images,
                price,
                "discountPrice",
                rating,
                badges,
                available,
                diet,
                "allowCakeMessage",
                variants,
                "variantCombinations",
                "variantPricingMode",
                addons,
                "stockQty",
                barcode,
                sku,
                "manufacturingDate",
                "expiryDate",
                "labelConfig",
                "gstRate",
                "hsnSac",
                "taxInclusive"
              FROM products
              WHERE ${whereSql}
              ORDER BY name
              LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
            `,
            listParams,
          );
          return { rows: listResult.rows, total };
        })()
      : (async () => {
          const listResult = await db.query(
            `
              SELECT
                id,
                "tenantId",
                "categoryId",
                "outletId",
                name,
                slug,
                description,
                images,
                price,
                "discountPrice",
                rating,
                badges,
                available,
                diet,
                "allowCakeMessage",
                variants,
                "variantCombinations",
                "variantPricingMode",
                addons,
                "stockQty",
                barcode,
                sku,
                "manufacturingDate",
                "expiryDate",
                "labelConfig",
                "gstRate",
                "hsnSac",
                "taxInclusive"
              FROM products
              WHERE ${whereSql}
              ORDER BY name
            `,
            params,
          );
          return { rows: listResult.rows, total: listResult.rows.length };
        })();

    const [productResult, categoryResult] = await Promise.all([
      productQuery,
      categoryQuery,
    ]);

    const products = hasProductBarcode
      ? productResult.rows.map((product) => {
          const variants = sanitizeVariants(product.variants);

          return {
            ...product,
            variants,
            variantCombinations: sanitizeVariantCombinations(
              product.variantCombinations,
              variants,
            ),
          };
        })
      : productResult.rows.map((product) => {
          const variants = sanitizeVariants(product.variants);
          const visibleProduct = {
            ...product,
            variants,
            variantCombinations: sanitizeVariantCombinations(
              product.variantCombinations,
              variants,
            ),
          };
          delete visibleProduct.barcode;
          delete visibleProduct.labelConfig;
          return visibleProduct;
        });

    const response = {
      products: withDisplayNames(
        searchParams.get("view") === "pos" ? products.map(slimForRegister) : products,
      ),
      categories: withDisplayNames(
        categoryResult.rows.map((category) => ({
          ...category,
          customVariants: sanitizeVariantDefinitions(category.customVariants),
        })),
      ),
    };

    if (paginated) {
      response.total = productResult.total;
      response.page = page;
      response.limit = limit;
      response.totalPages = Math.max(1, Math.ceil(productResult.total / limit));
    }

    return json(response);
  } catch (error) {
    console.error("Business products error:", error);
    return json({ error: "Failed to load products" }, 500);
  }
}

export async function POST(request) {
  const { user, error } = await requirePermission(request, "products", "create");

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();
    const body = await request.json();
    const invalid = refuseBody(privateBodies.product, body);
    if (invalid) return invalid;
    const variants = sanitizeVariants(body.variants);
    const combinations = sanitizeVariantCombinations(
      body.variantCombinations,
      variants,
    );
    const variantPricingMode = resolveVariantPricingMode({
      variantPricingMode: body.variantPricingMode,
      variantCombinations: combinations,
    });
    const combinationValidation =
      variantPricingMode === "combinations"
        ? validateVariantCombinations(body.variantCombinations, variants)
        : { valid: true };

    if (variants.length > MAX_VARIANT_GROUPS) {
      return err(`Use no more than ${MAX_VARIANT_GROUPS} variant groups.`, 400);
    }

    if (!combinationValidation.valid) {
      return err(combinationValidation.error, 400);
    }
    if (variantPricingMode === "combinations" && combinations.length === 0) {
      return err("Generate the combination pricing matrix before saving.", 400);
    }
    const hasBarcodeFields = ["barcode", "labelConfig"].some((field) =>
      Object.prototype.hasOwnProperty.call(body, field),
    );

    if (
      hasBarcodeFields &&
      !(await getTenantEnabledModules(user.tenantId)).includes("productBarcode")
    ) {
      return json({ error: "Enable the Product Barcode feature to manage barcodes." }, 403);
    }

    const name = catalogName(body.name);
    const categoryId = String(body.categoryId || "").trim();
    const price = Number(body.price);

    if (!name || !categoryId || !Number.isFinite(price) || price < 0) {
      return json(
        { error: "Name, category and a valid price are required." },
        400,
      );
    }

    const categoryResult = await db.query(
      `
        SELECT id
        FROM categories
        WHERE id = $1
          AND "tenantId" = $2
        LIMIT 1
      `,
      [categoryId, user.tenantId],
    );

    if (!categoryResult.rows[0]) {
      return json({ error: "Category not found." }, 404);
    }

    const discountPrice =
      body.discountPrice === null ||
      body.discountPrice === undefined ||
      body.discountPrice === ""
        ? null
        : Number(body.discountPrice);

    if (
      discountPrice !== null &&
      (!Number.isFinite(discountPrice) ||
        discountPrice < 0 ||
        discountPrice > price)
    ) {
      return json(
        { error: "Discount price must be between zero and the product price." },
        400,
      );
    }

    const outletCheck = await validateOutletForWrite(user.tenantId, body.outletId);

    if (!outletCheck.ok) {
      return json({ error: outletCheck.error }, 400);
    }

    const outletId = outletCheck.outlet ? outletCheck.outlet.id : null;

    /*
     * Optional retail stock. `null` = not tracked; a whole number >= 0 is a
     * real count, with 0 meaning out of stock on the storefront.
     */
    const rawStock = body.stockQty;

    const stockQty =
      rawStock === null || rawStock === undefined || rawStock === ""
        ? null
        : Math.floor(Number(rawStock));

    if (
      stockQty !== null &&
      (!Number.isFinite(stockQty) || stockQty < 0)
    ) {
      return json(
        { error: "Stock must be a whole number of zero or more." },
        400,
      );
    }

    const gst = readProductGst(body);

    if (gst.error) return json({ error: gst.error }, 400);

    const barcode = String(body.barcode || "").trim().slice(0, 64);
    const sku = String(body.sku || "").trim().slice(0, 64);

    if (sku) {
      const { rows: taken } = await db.query(
        `SELECT 1 FROM products WHERE "tenantId" = $1 AND LOWER(sku) = LOWER($2) LIMIT 1`,
        [user.tenantId, sku],
      );

      if (taken.length) return json({ error: "Another product already uses this SKU." }, 400);
    }
    const manufacturingDate = body.manufacturingDate || null;
    const expiryDate = body.expiryDate || null;

    if (manufacturingDate && expiryDate && expiryDate < manufacturingDate) {
      return json({ error: "Expiry date cannot be before manufacturing date." }, 400);
    }
    const labelConfig =
      body.labelConfig && typeof body.labelConfig === "object"
        ? body.labelConfig
        : null;

    /*
     * Plan limits (server-authoritative): the free plan caps the number
     * of products and the images per product. The business page blocks
     * these client-side and deep-links to the Features page on
     * PRODUCT_LIMIT_REACHED - this is the same boundary enforced here so
     * API calls cannot punch through it. Existing data (e.g. from a
     * downgrade) is never removed; only new additions are checked.
     */
    const images = Array.isArray(body.images) ? body.images : [];

    const [productCount, productLimit, imageLimit] = await Promise.all([
      db
        .query(
          `
            SELECT COUNT(*)::int AS count
            FROM products
            WHERE "tenantId" = $1
          `,
          [user.tenantId],
        )
        .then((r) => Number(r.rows[0]?.count || 0)),
      getProductLimit(user.tenantId),
      getImageLimit(user.tenantId),
    ]);

    /* A null limit means unlimited. */
    if (productLimit !== null && productCount >= productLimit) {
      return err(
        `Your plan allows up to ${productLimit} products. Enable a catalog feature to add more.`,
        403,
        "PRODUCT_LIMIT_REACHED",
      );
    }

    if (imageLimit !== null && images.length > imageLimit) {
      return err(
        `Your plan allows up to ${imageLimit} image${
          imageLimit !== 1 ? "s" : ""
        } per product. Enable a catalog feature to add more.`,
        403,
        "IMAGE_LIMIT_REACHED",
      );
    }

    /*
     * The type column's value set (veg/nonveg vs men/women/unisex) comes
     * from the store's resolved product label, so create mirrors update.
     */
    const { rows: tenantRows } = await db.query(
      `SELECT template, industry, "storefrontSettings" FROM tenants WHERE id = $1 LIMIT 1`,
      [user.tenantId],
    );

    const labelKind = resolveProductLabel(tenantRows[0] || {}).kind;

    const productId = crypto.randomUUID();
    const slug = await uniqueProductSlug(db, user.tenantId, name, {
      preferred: body.slug,
      description: body.description,
      price,
      discountPrice,
      variant: variants,
      id: productId,
    });

    const result = await db.query(
      `
        INSERT INTO products (
          id,
          "tenantId",
          "categoryId",
          "outletId",
          name,
          slug,
          description,
          images,
          price,
          "discountPrice",
          rating,
          badges,
          available,
          diet,
          "allowCakeMessage",
          variants,
          "variantCombinations",
          "variantPricingMode",
          addons,
          "stockQty",
          barcode,
          sku,
          "manufacturingDate",
          "expiryDate",
          "labelConfig",
          "gstRate",
          "hsnSac",
          "taxInclusive"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, NULL, $11::jsonb, $12, $13, $14, $15::jsonb, $16::jsonb, $17, $18::jsonb, $19, $20, $21, $22::date, $23::date, $24::jsonb, $25, $26, $27)
        RETURNING
          id,
          "tenantId",
          "categoryId",
          "outletId",
          name,
          slug,
          description,
          images,
          price,
          "discountPrice",
          rating,
          badges,
          available,
          diet,
          "allowCakeMessage",
          variants,
          "variantCombinations",
          "variantPricingMode",
          addons,
          "stockQty",
          barcode,
          sku,
          "manufacturingDate",
          "expiryDate",
          "labelConfig",
          "gstRate",
          "hsnSac",
          "taxInclusive"
      `,
      [
        productId,
        user.tenantId,
        categoryId,
        outletId,
        name,
        slug,
        String(body.description || ""),
        jsonValue(images),
        price,
        discountPrice,
        jsonValue(normalizeBadges(body.badges)),
        body.available !== false,
        normalizeProductValue(body.diet, labelKind),
        body.allowCakeMessage === true,
        jsonValue(variants),
        jsonValue(combinations),
        variantPricingMode,
        jsonValue(sanitizeAddons(body.addons)),
        stockQty,
        barcode || null,
        sku || null,
        manufacturingDate,
        expiryDate,
        labelConfig ? JSON.stringify(labelConfig) : null,
        gst.values.gstRate ?? null,
        gst.values.hsnSac ?? null,
        gst.values.taxInclusive ?? null,
      ],
    );

    return json({ product: result.rows[0] }, 201);
  } catch (error) {
    console.error("Business product creation error:", error);
    return json({ error: "Failed to create product" }, 500);
  }
}
