import { ensureSchema, getDb } from "@/lib/core/mongodb";
import { getActiveFeatures } from "@/lib/growth/features";

import { json, err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";

/**
 * GET /api/tenant/:slug/staff - active team members a customer can
 * request when booking (id + name only, minimal public payload).
 *
 * Roles are internal and are never included in the public response.
 *
 * Gated on `teams` like the rest of the area, but returns an EMPTY list
 * rather than a 403: this is an unauthenticated endpoint feeding a
 * storefront picker, and an error response there would break the page
 * instead of just hiding an option. "No team to pick from" and "this
 * store has no team feature" both correctly render as no picker.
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

    const suspended = await tenantSuspendedGuard(tenant.id);

    if (suspended) return suspended;

    const enabled = await getActiveFeatures(tenant.id);

    if (!enabled.includes("teams")) {
      return json({ staff: [] });
    }

    const { rows } = await db.query(
      `
        SELECT id, name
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
