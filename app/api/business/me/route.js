import { NextResponse } from "next/server";

import { ensureSchema, getDb } from "@/lib/mongodb";
import { extractToken, verifyToken } from "@/lib/auth";

const json = (data, status = 200) => NextResponse.json(data, { status });

async function getTenantById(db, tenantId) {
  const { rows } = await db.query(
    `
      SELECT
        id,
        slug,
        name,
        tagline,
        logo,
        banner,
        "primaryColor",
        "accentColor",
        "bgTint",
        "whatsappNumber",
        phone,
        email AS "businessEmail",
        address,
        "businessHours",
        "deliveryFee",
        "minOrder",
        "prepTimeMins",
        "socialLinks",
        "seoTitle",
        "seoDesc",
        template
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] || null;
}

export async function GET(request) {
  const user = verifyToken(extractToken(request));

  if (!user) {
    return json({ error: "unauthorized" }, 401);
  }

  try {
    await ensureSchema();

    const db = getDb();
    const { rows } = await db.query(
      `
        SELECT id, "tenantId", email, name, phone, role
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [user.userId],
    );

    const loggedInUser = rows[0];

    if (!loggedInUser) {
      return json({ error: "User not found" }, 404);
    }

    const tenant = await getTenantById(db, loggedInUser.tenantId);

    if (!tenant) {
      return json({ error: "Business not found" }, 404);
    }

    return json({
      user: loggedInUser,
      business: tenant,
      tenant,
    });
  } catch (error) {
    console.error("Business profile error:", error);
    return json({ error: "Failed to load business profile" }, 500);
  }
}
