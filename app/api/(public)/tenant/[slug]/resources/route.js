import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { resolveResourceAmenities } from "@/lib/bookings/resource-settings";

/**
 * GET /api/tenant/:slug/resources
 *
 * Active resources for the storefront booking flow. Guests see id,
 * name, type, zone, capacity, photo gallery and today's remaining
 * bookings. `?outletId=` scopes the list to one branch.
 */
export async function GET(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();

    const { slug } = await params;

    const { searchParams } = new URL(request.url);

    const outletId = searchParams.get("outletId");

    const { rows: tenantRows } = await db.query(
      `
        SELECT id, "resourceSettings" FROM tenants WHERE slug = $1 LIMIT 1
      `,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("Store not found", 404);
    }

    const suspended = await tenantSuspendedGuard(tenant.id);

    if (suspended) return suspended;

    const today = new Date().toISOString().slice(0, 10);

    const { rows } = await db.query(
      `
        SELECT r.id, r.name, r.type, r.zone, r.capacity, r."stockQty", r.price, r.images,
               r.description, r.amenities,
               (
                 SELECT COUNT(*)::int
                 FROM orders o
                 WHERE o."resourceId" = r.id
                   AND LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
                   AND o.status NOT IN ('cancelled')
                   AND DATE(o."scheduledAt") = $2::date
               ) AS "bookingsToday"
        FROM resources r
        WHERE r."tenantId" = $1
          AND r."isActive" = true
          AND ($3::text IS NULL OR r."outletId" = $3::text)
        ORDER BY r."orderIndex", r.name
      `,
      [tenant.id, today, outletId],
    );

    const settings = tenant.resourceSettings || null;

    return json({
      resources: rows.map((resource) => ({
        ...resource,
        amenities: resolveResourceAmenities(resource, settings),
      })),
    });
  } catch (e) {
    console.error("Public resources error:", e);
    return err("Failed to load resources", 500);
  }
}
