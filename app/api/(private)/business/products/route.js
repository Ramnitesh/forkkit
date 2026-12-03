import crypto from "crypto";

import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getTenantEnabledModules } from "@/lib/wallet";
import { hasPermission } from "@/lib/permissions";
import { validateOutletForWrite } from "@/lib/outlets";
import { getImageLimit, getProductLimit } from "@/lib/plan-limits";
import { normalizeBadges } from "@/lib/badges";
import { sanitizeVariants, sanitizeAddons } from "@/lib/product-sync";
import {
  MAX_VARIANT_GROUPS,
  sanitizeVariantDefinitions,
  sanitizeVariantCombinations,
  resolveVariantPricingMode,
  validateVariantCombinations,
} from "@/lib/variant-combinations";
import { normalizeProductValue } from "@/lib/product-types";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { uniqueProductSlug } from "@/lib/product-slug";

const jsonValue = (value) => JSON.stringify(value ?? []);

export async function GET(request) {
  const { user, error } = await requirePermission(request, "products", "read");

  if (error) return error;
  try {
    await ensureSchema();
    const db = getDb();

    const { searchParams } = new URL(request.url);

    const outletFilter = searchParams.get("outletId") || null;

    const enabledModules = await getTenantEnabledModules(user.tenantId);
    const hasProductBarcode =
      enabledModules.includes("productBarcode") ||
      hasPermission(user, "products", "edit") ||
      ["owner", "manager", "super_admin"].includes(
        String(user.role || "").toLowerCase(),
      );

    const [productResult, categoryResult] = await Promise.all([
      db.query(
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
            "manufacturingDate",
            "expiryDate",
            "labelConfig"
          FROM products
          WHERE "tenantId" = $1
            AND ($2::text IS NULL OR "outletId" = $2::text OR "outletId" IS NULL)
          ORDER BY name
        `,
        [user.tenantId, outletFilter],
      ),
      db.query(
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
      ),
    ]);

    return json({
      products: hasProductBarcode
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
          }),
      categories: categoryResult.rows.map((category) => ({
        ...category,
        customVariants: sanitizeVariantDefinitions(category.customVariants),
      })),
    });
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

    const name = String(body.name || "").trim();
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

    const barcode = String(body.barcode || "").trim().slice(0, 64);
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
          "manufacturingDate",
          "expiryDate",
          "labelConfig"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, NULL, $11::jsonb, $12, $13, $14, $15::jsonb, $16::jsonb, $17, $18::jsonb, $19, $20, $21::date, $22::date, $23::jsonb)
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
          "manufacturingDate",
          "expiryDate",
          "labelConfig"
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
        manufacturingDate,
        expiryDate,
        labelConfig ? JSON.stringify(labelConfig) : null,
      ],
    );

    return json({ product: result.rows[0] }, 201);
  } catch (error) {
    console.error("Business product creation error:", error);
    return json({ error: "Failed to create product" }, 500);
  }
}
