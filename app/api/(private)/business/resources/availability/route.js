import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import {
  getResourceBookingAvailability,
  normalizeResourceIds,
} from "@/lib/bookings";

/**
 * GET /api/business/resources/availability
 *
 * Live unit counts for the POS resource picker. Unlike the daily counters on
 * the Resources screen, this narrows claims to bookings whose window overlaps
 * the requested `scheduledAt`. The record currently open in the register can
 * be excluded with `excludeOrderId`, so editing it does not block itself.
 */
export async function GET(request) {
  const { user, error } = await requireModule(
    request,
    "bookings",
    ["resources", "orders"],
    "read",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();
    const { searchParams } = new URL(request.url);

    const scheduledAt =
      searchParams.get("scheduledAt") || new Date().toISOString();
    const checkout = searchParams.get("checkOut");
    const outletId = searchParams.get("outletId");
    const excludeOrderId = searchParams.get("excludeOrderId");
    const slotMinutes = Number(searchParams.get("slotMinutes")) || undefined;

    let resourceIds = normalizeResourceIds(
      String(searchParams.get("resourceIds") || "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    );

    if (resourceIds.length === 0) {
      const { rows } = await db.query(
        `
          SELECT id
          FROM resources
          WHERE "tenantId" = $1 AND "isActive" = true
          ORDER BY "orderIndex", name
        `,
        [user.tenantId],
      );

      resourceIds = rows.map((row) => row.id);
    }

    const resourceAvailability = await getResourceBookingAvailability(db, {
      tenantId: user.tenantId,
      resourceIds,
      scheduledAt,
      checkOut: checkout,
      nights: searchParams.get("nights"),
      outletId,
      excludeOrderId,
      slotMinutes,
    });

    return json({
      scheduledAt,
      checkOut: checkout || null,
      resourceAvailability,
    });
  } catch (e) {
    console.error("Resource availability error:", e);

    return err("Failed to load resource availability", 500);
  }
}
