import { NextResponse } from "next/server";

import { ensureSchema, getDb } from "@/lib/mongodb";
import { extractToken, verifyToken } from "@/lib/auth";

const json = (data, status = 200) => NextResponse.json(data, { status });

export async function GET(request) {
  const user = verifyToken(extractToken(request));

  if (!user) {
    return json({ error: "unauthorized" }, 401);
  }

  try {
    await ensureSchema();
    const db = getDb();

    const [productResult, categoryResult] = await Promise.all([
      db.query(
        `
          SELECT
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
          FROM products
          WHERE "tenantId" = $1
          ORDER BY name
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT
            id,
            "tenantId",
            name,
            "orderIndex" AS "order",
            icon,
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
