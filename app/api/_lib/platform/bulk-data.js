/*
 * Bulk export and import of a store's data. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import crypto from "crypto";
import { getDb } from "@/lib/core/mongodb";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { backfillProductSlugs, migrateProductSlugs } from "@/lib/catalog/product-slug";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import {
  json,
  normalizeText,
  normalizeName,
  parseOptionalNumber,
  parseBooleanField,
  parseDiet,
  parseBadges,
} from "@/api/_lib/platform/shared";
import { catalogName } from "@/lib/catalog/display-names";

export async function bulkDataGet(context) {
  const { url, db, action, tenantId } = context;

  /* =====================================================
     BULK DATA STATE
  ===================================================== */

  if (action === "bulk-data") {
    const tenantId = url.searchParams.get("tenantId");

    if (!tenantId) {
      return json(
        {
          error: "tenantId is required.",
        },
        400,
      );
    }

    const tenantResult = await db.query(
      `
          SELECT
            id,
            name,
            slug,
            email,
            phone,
            address,
            template
          FROM tenants
          WHERE id = $1
          LIMIT 1
        `,
      [tenantId],
    );

    const tenant = tenantResult.rows[0];

    if (!tenant) {
      return json(
        {
          error: "Tenant not found.",
        },
        404,
      );
    }

    const categoriesResult = await db.query(
      `
          SELECT
            id,
            name,
            "orderIndex" AS "order",
            icon
          FROM categories
          WHERE "tenantId" = $1
          ORDER BY "orderIndex" ASC, name ASC
        `,
      [tenantId],
    );

    const productsResult = await db.query(
      `
          SELECT
            p.id,
            p.name,
            p.price,
            p."discountPrice",
            p.available,
            p.diet,
            p."categoryId",
            c.name AS "categoryName"
          FROM products p
          LEFT JOIN categories c
            ON c.id = p."categoryId"
          WHERE p."tenantId" = $1
          ORDER BY p.name ASC
        `,
      [tenantId],
    );

    return json({
      tenant,
      categories: categoriesResult.rows,
      products: productsResult.rows,
    });
  }
}

export async function bulkDataPost(context) {
  const { body, db, action, tenantId } = context;

  /* =====================================================
     BULK DATA IMPORT
  ===================================================== */

  if (action === "bulk-data") {
    const { tenantId, categories = [], products = [] } = body || {};

    if (!tenantId) {
      return json(
        {
          error: "tenantId is required.",
        },
        400,
      );
    }

    const tenantResult = await db.query(
      `
          SELECT id, name, template, industry, "storefrontSettings"
          FROM tenants
          WHERE id = $1
          LIMIT 1
        `,
      [tenantId],
    );

    if (!tenantResult.rows[0]) {
      return json(
        {
          error: "Tenant not found.",
        },
        404,
      );
    }

    const tenant = tenantResult.rows[0];

    const labelKind = resolveProductLabel(tenant).kind;

    const client = await db.connect();

    try {
      await client.query("BEGIN");

      const existingCategoriesResult = await client.query(
        `
            SELECT id, name, "orderIndex", icon
            FROM categories
            WHERE "tenantId" = $1
          `,
        [tenantId],
      );

      const existingCategories = existingCategoriesResult.rows;
      const categoryMap = new Map(
        existingCategories.map((category) => [
          normalizeName(category.name),
          category,
        ]),
      );

      const categoryCreates = [];
      const normalizedIncomingKeys = new Set();

      for (const category of Array.isArray(categories) ? categories : []) {
        const name = normalizeText(category?.name);

        if (!name) {
          continue;
        }

        const key = normalizeName(name);

        if (normalizedIncomingKeys.has(key)) {
          continue;
        }

        normalizedIncomingKeys.add(key);

        if (!categoryMap.has(key)) {
          const orderValue = parseOptionalNumber(category?.order ?? 0);
          const nextOrder = Number.isFinite(orderValue)
            ? orderValue
            : categoryCreates.length + existingCategories.length + 1;

          categoryCreates.push({
            id: crypto.randomUUID(),
            tenantId,
            name: catalogName(name),
            orderIndex: Number.isFinite(nextOrder) ? nextOrder : 1,
            icon: normalizeText(category?.icon || ""),
          });

          categoryMap.set(key, {
            id: categoryCreates[categoryCreates.length - 1].id,
            name,
            tenantId,
          });
        }
      }

      for (const category of categoryCreates) {
        await client.query(
          `
              INSERT INTO categories (
                id,
                "tenantId",
                name,
                "orderIndex",
                icon
              )
              VALUES ($1, $2, $3, $4, $5)
            `,
          [
            category.id,
            category.tenantId,
            category.name,
            category.orderIndex,
            category.icon || null,
          ],
        );
      }

      const finalCategoriesResult = await client.query(
        `
            SELECT id, name, "orderIndex" AS "order", icon
            FROM categories
            WHERE "tenantId" = $1
          `,
        [tenantId],
      );

      const finalCategoryMap = new Map(
        finalCategoriesResult.rows.map((category) => [
          normalizeName(category.name),
          category,
        ]),
      );

      const validProducts = [];
      const skippedProducts = [];

      const existingProductKeys = new Set(
        (
          await client.query(
            `
                SELECT LOWER(TRIM(name)) AS key, "categoryId"
                FROM products
                WHERE "tenantId" = $1
              `,
            [tenantId],
          )
        ).rows.map((row) => `${row.categoryid || ""}|${row.key}`),
      );

      for (const product of Array.isArray(products) ? products : []) {
        const productCategory = normalizeText(product?.category);
        const productName = normalizeText(product?.name);
        const productPrice = parseOptionalNumber(product?.price);

        if (!productCategory) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Category is required.",
          });
          continue;
        }

        if (!productName) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Product name is required.",
          });
          continue;
        }

        if (productPrice === null || !Number.isFinite(productPrice)) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Price must be numeric.",
          });
          continue;
        }

        if (productPrice < 0) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Price cannot be negative.",
          });
          continue;
        }

        const categoryRecord = finalCategoryMap.get(
          normalizeName(productCategory),
        );

        if (!categoryRecord) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason:
              "Category not found in the selected tenant or uploaded sheet.",
          });
          continue;
        }

        const discountPrice = parseOptionalNumber(product?.discountPrice);

        if (discountPrice !== null && discountPrice < 0) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Discount price cannot be negative.",
          });
          continue;
        }

        if (
          discountPrice !== null &&
          (!Number.isFinite(discountPrice) || discountPrice > productPrice)
        ) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Discount price cannot be greater than price.",
          });
          continue;
        }

        const dietValue = parseDiet(product?.diet, labelKind);

        if (
          product?.diet !== undefined &&
          product?.diet !== null &&
          product?.diet !== "" &&
          !dietValue
        ) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason:
              labelKind === "gender"
                ? "Gender must be one of: men, women or unisex."
                : "Diet must be one of: veg or nonveg.",
          });
          continue;
        }

        const available = parseBooleanField(product?.available);

        if (
          product?.available !== undefined &&
          product?.available !== null &&
          product?.available !== "" &&
          available === null
        ) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Available must be true or false.",
          });
          continue;
        }

        const productKey = `${categoryRecord.id}|${normalizeName(productName)}`;

        if (existingProductKeys.has(productKey)) {
          skippedProducts.push({
            row: product?.row ?? null,
            product,
            reason: "Existing product skipped.",
          });
          continue;
        }

        validProducts.push({
          id: crypto.randomUUID(),
          tenantId,
          categoryId: categoryRecord.id,
          name: catalogName(productName),
          description: normalizeText(product?.description || ""),
          price: productPrice,
          discountPrice: discountPrice ?? null,
          badges: parseBadges(product?.badges || []),
          available: available ?? true,
          diet: normalizeProductValue(dietValue, labelKind),
        });

        existingProductKeys.add(productKey);
      }

      for (const product of validProducts) {
        await client.query(
          `
              INSERT INTO products (
                id,
                "tenantId",
                "categoryId",
                name,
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
                addons
              )
              VALUES (
                $1, $2, $3, $4, $5, '[]'::jsonb, $6, $7, NULL, $8::jsonb, $9, $10, false, '[]'::jsonb, '[]'::jsonb
              )
            `,
          [
            product.id,
            product.tenantId,
            product.categoryId,
            product.name,
            product.description,
            product.price,
            product.discountPrice,
            JSON.stringify(product.badges || []),
            product.available,
            product.diet,
          ],
        );
      }

      await client.query("COMMIT");

      await backfillProductSlugs(getDb());
      await migrateProductSlugs(getDb());

      return json({
        success: true,
        summary: {
          categoriesCreated: categoryCreates.length,
          categoriesExisting: existingCategories.length,
          productsCreated: validProducts.length,
          productsSkipped: skippedProducts.length,
          errors: skippedProducts.length,
        },
        skipped: skippedProducts,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
