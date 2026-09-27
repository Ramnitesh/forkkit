import { NextResponse } from "next/server";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { extractToken, verifyToken } from "@/lib/auth";
import { createStarterCatalog } from "@/lib/catalog";
import { ALLOWED_TEMPLATES, buildStarter } from "@/lib/templates";
import { requirePlatformAdmin as requirePlatformAdminUser } from "@/lib/platformAuth";

function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

async function requirePlatformAdmin(request) {
  const token = extractToken(request);
  const payload = verifyToken(token);

  if (!payload?.userId) {
    return { response: json({ error: "unauthorized" }, 401) };
  }

  const db = getDb();
  const result = await db.query(
    `
      SELECT id, "tenantId", role
      FROM users
      WHERE id = $1
      LIMIT 1
    `,
    [payload.userId],
  );

  const auth = requirePlatformAdminUser(result.rows[0]);

  if (!auth.ok) {
    return { response: json({ error: auth.error }, auth.status) };
  }

  return { db, user: auth.user };
}

export async function PUT(request, { params }) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (auth.response) {
      return auth.response;
    }

    const resolvedParams = await params;
    const tenantId = resolvedParams?.tenantId;
    const body = await request.json();
    const template = String(body?.template || "")
      .trim()
      .toLowerCase();
    const replaceCatalog = body?.replaceCatalog === true;

    if (!ALLOWED_TEMPLATES.includes(template) || !buildStarter(template)) {
      return json({ error: "Invalid business type" }, 400);
    }

    const themeCfg = buildStarter(template);
    const theme = {
      banner: themeCfg.theme.banner,
      primaryColor: themeCfg.theme.primaryColor,
      accentColor: themeCfg.theme.accentColor,
      bgTint: themeCfg.theme.bgTint,
    };

    const tenantResult = await auth.db.query(
      `
        SELECT id, slug, name, template
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [tenantId],
    );

    if (!tenantResult.rows[0]) {
      return json({ error: "Tenant not found" }, 404);
    }

    if (!replaceCatalog) {
      const result = await auth.db.query(
        `
          UPDATE tenants
          SET template = $1,
              banner = $2,
              "primaryColor" = $3,
              "accentColor" = $4,
              "bgTint" = $5
          WHERE id = $6
          RETURNING id, slug, name, template, banner, "primaryColor", "accentColor", "bgTint"
        `,
        [
          template,
          theme.banner,
          theme.primaryColor,
          theme.accentColor,
          theme.bgTint,
          tenantId,
        ],
      );

      return json({
        success: true,
        tenant: result.rows[0],
        catalogReplaced: false,
      });
    }

    const client = await auth.db.connect();

    try {
      await client.query("BEGIN");

      await client.query(`DELETE FROM products WHERE "tenantId" = $1`, [
        tenantId,
      ]);
      await client.query(`DELETE FROM categories WHERE "tenantId" = $1`, [
        tenantId,
      ]);

      await createStarterCatalog(client, tenantId, template);

      const updatedTenant = await client.query(
        `
          UPDATE tenants
          SET template = $1,
              banner = $2,
              "primaryColor" = $3,
              "accentColor" = $4,
              "bgTint" = $5
          WHERE id = $6
          RETURNING id, slug, name, template, banner, "primaryColor", "accentColor", "bgTint"
        `,
        [
          template,
          theme.banner,
          theme.primaryColor,
          theme.accentColor,
          theme.bgTint,
          tenantId,
        ],
      );

      await client.query("COMMIT");

      return json({
        success: true,
        tenant: updatedTenant.rows[0],
        catalogReplaced: true,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Business type change error:", error);

    return json(
      { error: error?.message || "Unable to change business type" },
      500,
    );
  }
}
