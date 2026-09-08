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
    const { rows: orders } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "tenantSlug",
          customer,
          mode,
          "scheduledAt",
          occasion,
          "cakeMessage",
          notes,
          items,
          subtotal,
          "deliveryFee",
          total,
          status,
          "createdAt"
        FROM orders
        WHERE "tenantId" = $1
        ORDER BY "createdAt" DESC
        LIMIT 100
      `,
      [user.tenantId],
    );
    const { rows: tenant } = await db.query(
      `
        SELECT id, slug, name, template
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    return json({ orders, tenant: tenant[0] || null });
  } catch (error) {
    console.error("Business orders error:", error);
    return json({ error: "Failed to load orders" }, 500);
  }
}
