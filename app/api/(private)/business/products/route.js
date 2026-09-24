import crypto from "crypto";

import { ensureSchema, getDb } from "@/lib/mongodb";

import { json } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { validateOutletForWrite } from "@/lib/outlets";

const jsonValue = (value) => JSON.stringify(value ?? []);

export async function GET(request) {
  const { user, error } = await requirePermission(request, "products", "read");

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();

    const { searchParams } = new URL(request.url);

    const outletFilter = searchParams.get("outletId") || null;

    const [productResult, categoryResult] = await Promise.all([
      db.query(
        `
          SELECT
            id,
            "tenantId",
            "categoryId",
            "outletId",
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
      products: productResult.rows,
      categories: categoryResult.rows,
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

    const productId = crypto.randomUUID();
    const result = await db.query(
      `
        INSERT INTO products (
          id,
          "tenantId",
          "categoryId",
          "outletId",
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
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, NULL, $10::jsonb, $11, $12, $13, $14::jsonb, $15::jsonb)
        RETURNING
          id,
          "tenantId",
          "categoryId",
          "outletId",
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
      `,
      [
        productId,
        user.tenantId,
        categoryId,
        outletId,
        name,
        String(body.description || ""),
        jsonValue(Array.isArray(body.images) ? body.images : []),
        price,
        discountPrice,
        jsonValue(Array.isArray(body.badges) ? body.badges : []),
        body.available !== false,
        body.diet || "veg",
        body.allowCakeMessage === true,
        jsonValue(Array.isArray(body.variants) ? body.variants : []),
        jsonValue(Array.isArray(body.addons) ? body.addons : []),
      ],
    );

    return json({ product: result.rows[0] }, 201);
  } catch (error) {
    console.error("Business product creation error:", error);
    return json({ error: "Failed to create product" }, 500);
  }
}
