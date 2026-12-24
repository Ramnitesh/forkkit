import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { readProductGst } from "@/lib/catalog/product-gst";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { normalizeBadges } from "@/lib/business/badges";
import { sanitizeVariants, sanitizeAddons } from "@/lib/catalog/product-sync";
import {
  MAX_VARIANT_GROUPS,
  resolveVariantPricingMode,
  sanitizeVariantCombinations,
  syncVariantCombinations,
  validateVariantCombinations,
} from "@/lib/catalog/variant-combinations";
import {
  rememberProductSlug,
  uniqueProductSlug,
} from "@/lib/catalog/product-slug";

import { json, err, buildUpdate, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { catalogName } from "@/lib/catalog/display-names";

/** PUT/DELETE /api/business/products/:id */
export async function PUT(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "edit");

  if (error) return error;

  const { id: productId } = await params;

  const body = await request.json();
  const invalid = refuseBody(privateBodies.product, body);
  if (invalid) return invalid;
  const hasBarcodeFields = ["barcode", "labelConfig"].some((field) =>
    Object.prototype.hasOwnProperty.call(body, field),
  );

  if (
    hasBarcodeFields &&
    !(await getTenantEnabledModules(user.tenantId)).includes("productBarcode")
  ) {
    return err("Enable the Product Barcode feature to manage barcodes", 403);
  }

  const { rows: tenantRows } = await db.query(
    `SELECT template, industry, "storefrontSettings" FROM tenants WHERE id = $1 LIMIT 1`,
    [user.tenantId],
  );

  if (!tenantRows[0]) {
    return err("Tenant not found", 404);
  }

  if (Object.prototype.hasOwnProperty.call(body, "diet")) {
    /*
     * Value set follows the store's resolved product label (diet for food
     * / custom stores, gender for salon and retail) - not the template.
     */
    body.diet = normalizeProductValue(
      body.diet,
      resolveProductLabel(tenantRows[0]).kind,
    );
  }

  if (Object.prototype.hasOwnProperty.call(body, "badges")) {
    body.badges = normalizeBadges(body.badges);
  }

  if (Object.prototype.hasOwnProperty.call(body, "variants")) {
    body.variants = sanitizeVariants(body.variants);

    if (body.variants.length > MAX_VARIANT_GROUPS) {
      return err(`Use no more than ${MAX_VARIANT_GROUPS} variant groups.`, 400);
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, "addons")) {
    body.addons = sanitizeAddons(body.addons);
  }

  /*
   * Retail stock arrives from a number input, so it can be "", null or a
   * float. Normalise to null (not tracked) or a whole number >= 0 before it
   * reaches buildUpdate.
   */
  if (Object.prototype.hasOwnProperty.call(body, "stockQty")) {
    const rawStock = body.stockQty;

    if (rawStock === null || rawStock === undefined || rawStock === "") {
      body.stockQty = null;
    } else {
      const parsed = Math.floor(Number(rawStock));

      if (!Number.isFinite(parsed) || parsed < 0) {
        return err("Stock must be a whole number of zero or more", 400);
      }

      body.stockQty = parsed;
    }
  }

  const gst = readProductGst(body);

  if (gst.error) return err(gst.error, 400);

  Object.assign(body, gst.values);

  if (Object.prototype.hasOwnProperty.call(body, "barcode")) {
    body.barcode = String(body.barcode || "").trim().slice(0, 64) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, "sku")) {
    body.sku = String(body.sku || "").trim().slice(0, 64) || null;

    if (body.sku) {
      const { rows: taken } = await db.query(
        `SELECT 1 FROM products WHERE "tenantId" = $1 AND LOWER(sku) = LOWER($2) AND id <> $3 LIMIT 1`,
        [user.tenantId, body.sku, productId],
      );

      if (taken.length) return err("Another product already uses this SKU", 400);
    }
  }

  if (body.manufacturingDate && body.expiryDate && body.expiryDate < body.manufacturingDate) {
    return err("Expiry date cannot be before manufacturing date", 400);
  }

  const { rows: existingRows } = await db.query(
    `
      SELECT
        name, slug, description, price, "discountPrice", variants,
        "variantCombinations", "variantPricingMode"
      FROM products
      WHERE id=$1 AND "tenantId"=$2
      LIMIT 1
    `,
    [productId, user.tenantId],
  );

  if (!existingRows[0]) {
    return err("Product not found", 404);
  }

  const current = existingRows[0];

  /*
   * The same price rules as creating a product, applied when an edit sends a
   * price. A value that is not sent is compared as it is stored.
   */
  const sent = (field) => Object.prototype.hasOwnProperty.call(body, field);

  if (sent("price") || sent("discountPrice")) {
    if (body.discountPrice === "") body.discountPrice = null;

    const price = Number(sent("price") ? body.price : current.price);

    if (sent("price") && (body.price === null || body.price === "" || !Number.isFinite(price) || price < 0)) {
      return err("Price must be zero or more.", 400);
    }

    const discount = sent("discountPrice") ? body.discountPrice : current.discountPrice;

    if (
      discount !== null &&
      discount !== undefined &&
      (!Number.isFinite(Number(discount)) || Number(discount) < 0 || Number(discount) > price)
    ) {
      return err("Discount price must be between zero and the product price.", 400);
    }
  }

  const nextVariants = body.variants ?? sanitizeVariants(current.variants);

  if (
    Object.prototype.hasOwnProperty.call(body, "variantCombinations")
  ) {
    body.variantCombinations = sanitizeVariantCombinations(
      body.variantCombinations,
      nextVariants,
    );
  } else if (Object.prototype.hasOwnProperty.call(body, "variants")) {
    const basePrice =
      Number(body.discountPrice ?? current.discountPrice) > 0 &&
      Number(body.discountPrice ?? current.discountPrice) <
        Number(body.price ?? current.price)
        ? Number(body.discountPrice ?? current.discountPrice)
        : Number((body.price ?? current.price) || 0);
    body.variantCombinations = syncVariantCombinations(
      current.variantCombinations,
      nextVariants,
      basePrice,
    );
  }

  const nextCombinations =
    body.variantCombinations ??
    sanitizeVariantCombinations(current.variantCombinations, nextVariants);
  const nextPricingMode = resolveVariantPricingMode({
    variantPricingMode:
      body.variantPricingMode ?? current.variantPricingMode,
    variantCombinations: nextCombinations,
  });
  const variantPricingChanged = [
    "variants",
    "variantCombinations",
    "variantPricingMode",
  ].some((field) => Object.prototype.hasOwnProperty.call(body, field));

  if (Object.prototype.hasOwnProperty.call(body, "variantPricingMode")) {
    body.variantPricingMode = nextPricingMode;
  }

  if (variantPricingChanged && nextPricingMode === "combinations") {
    if (nextCombinations.length === 0) {
      return err("Generate the combination pricing matrix before saving.", 400);
    }

    const combinationValidation = validateVariantCombinations(
      nextCombinations,
      nextVariants,
    );

    if (!combinationValidation.valid) {
      return err(combinationValidation.error, 400);
    }
  }
  /* Names are saved in title case. A change of capitals alone is not a rename. */
  if (typeof body.name === "string") body.name = catalogName(body.name);

  const nameChanged =
    Object.prototype.hasOwnProperty.call(body, "name") &&
    String(body.name || "").trim().toLowerCase() !==
      String(current.name || "").trim().toLowerCase();

  const descriptiveFieldsChanged = [
    "description",
    "price",
    "discountPrice",
    "variants",
  ].some((field) => Object.prototype.hasOwnProperty.call(body, field));

  if (
    nameChanged ||
    descriptiveFieldsChanged ||
    Object.prototype.hasOwnProperty.call(body, "slug")
  ) {
    await rememberProductSlug(db, productId, current.slug);

    body.slug = await uniqueProductSlug(
      db,
      user.tenantId,
      nameChanged ? body.name : current.name,
      {
        excludeId: productId,
        id: productId,
        description: body.description ?? current.description,
        price: body.price ?? current.price,
        discountPrice: body.discountPrice ?? current.discountPrice,
        variant: body.variants ?? current.variants,
      },
    );
  }

  const allowed = [
    "categoryId",
    "name",
    "slug",
    "description",
    "images",
    "price",
    "discountPrice",
    "rating",
    "badges",
    "available",
    "diet",
    "allowCakeMessage",
    "variants",
    "variantCombinations",
    "variantPricingMode",
    "addons",
    "stockQty",
    "barcode",
    "sku",
    "manufacturingDate",
    "expiryDate",
    "labelConfig",
    "gstRate",
    "hsnSac",
    "taxInclusive",
  ];

  const { set, values } = buildUpdate(body, allowed);

  if (!set.length) {
    return err("Nothing to update", 400);
  }

  await db.query(
    `
      UPDATE products
      SET ${set.join(", ")}
      WHERE id=$${values.length + 1}
      AND "tenantId"=$${values.length + 2}
    `,
    [...values, productId, user.tenantId],
  );

  return json({
    success: true,
  });
}

export async function DELETE(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "delete");

  if (error) return error;

  const { id: productId } = await params;

  await db.query(
    `
      DELETE FROM products
      WHERE id=$1
      AND "tenantId"=$2
    `,
    [productId, user.tenantId],
  );

  return json({
    success: true,
  });
}
