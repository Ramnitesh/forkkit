import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";

/**
 * GET /api/tenant/:slug/staff — active team members a customer can
 * request when booking (id + name only, minimal public payload).
 */
export async function GET(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();

    const { slug } = await params;

    const { rows: tenantRows } = await db.query(
      `
        SELECT id FROM tenants WHERE slug = $1 LIMIT 1
      `,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) return err("Store not found", 404);

    const { rows } = await db.query(
      `
        SELECT id, name, role
        FROM users
        WHERE "tenantId" = $1
          AND "isActive" = true
          AND role IN ('owner', 'manager', 'staff')
        ORDER BY name
        LIMIT 50
      `,
      [tenant.id],
    );

    return json({ staff: rows });
  } catch (e) {
    console.error("Public staff list error:", e);
    return err("Failed to load staff", 500);
  }
}
