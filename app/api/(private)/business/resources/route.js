import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { getTenantEnabledModules } from "@/lib/wallet";
import { getStaffRecordScope } from "@/lib/staff-access";
import {
  normalizeResourceAmenities,
  normalizeResourceDescription,
} from "@/lib/resource-details";

const RESOURCE_TYPES = [
  "table",
  "room",
  "bed",
  "seat",
  "parking",
  "workstation",
  "chair",
  "other",
];

/**
 * GET /api/business/resources - list resources with today's booking
 * counts. Gated by the resources module (Business plan+).
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "resources", "resources", "read");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const modules = await getTenantEnabledModules(user.tenantId);

    const hasResources = modules.includes("resources");

    if (!hasResources) {
      return json({ hasResources: false, resources: [] });
    }

    const today = new Date().toISOString().slice(0, 10);

    /*
     * Staff see the resource list, but the booking counters must follow
     * the same assignment scope as the records themselves. Owners and
     * managers (and every tenant without the teams feature) get the
     * unscoped totals.
     */
    const staffScopeId = await getStaffRecordScope(user);

    const bookingParams = [user.tenantId, today];

    let bookingStaffClause = "";

    if (staffScopeId) {
      bookingParams.push(staffScopeId);
      bookingStaffClause = ` AND "assignedStaffId" = $${bookingParams.length}`;
    }

    const [resourceRows, bookingRows, liveBookingRows] = await Promise.all([
      db.query(
        `
          SELECT id, name, type, zone, capacity, "stockQty", price, images, description, amenities, "isActive", "orderIndex"
          FROM resources
          WHERE "tenantId" = $1
          ORDER BY "orderIndex", name
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT
            "resourceId",
            COUNT(*) FILTER (
              WHERE DATE("scheduledAt") = $2::date
            )::int AS "bookingsToday",
            COUNT(*)::int AS "bookingsTotal"
          FROM orders
          WHERE "tenantId" = $1
            AND "resourceId" IS NOT NULL
            AND (
              LOWER(TRIM(COALESCE(mode, ''))) IN ('booking', 'appointment', 'reservation')
              OR (
                LOWER(TRIM(COALESCE(mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
                AND NULLIF("scheduledAt", '') IS NOT NULL
              )
            )
            AND LOWER(COALESCE(status, '')) <> 'cancelled'
            ${bookingStaffClause}
          GROUP BY "resourceId"
        `,
        bookingParams,
      ),
      /*
       * The cards show live occupancy, not just a count. The ±1 day window
       * covers timezone edges and overnight stays; the browser decides which
       * booking is active right now from the actual start/end instants.
       */
      db.query(
        `
          SELECT
            o.id,
            o."bookingId",
            o."resourceId",
            o."scheduledAt",
            o."checkOut",
            o.nights,
            o.status,
            o.mode,
            o.customer,
            o.items,
            o.total,
            o."paymentStatus",
            o."assignedStaffId",
            o."createdAt"
          FROM orders o
          WHERE o."tenantId" = $1
            AND o."resourceId" IS NOT NULL
            AND LOWER(COALESCE(o.status, '')) <> 'cancelled'
            AND (
              LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
              OR (
                LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
                AND NULLIF(o."scheduledAt", '') IS NOT NULL
              )
            )
            AND (
              DATE(o."scheduledAt") BETWEEN ($2::date - 1) AND ($2::date + 1)
              OR (
                NULLIF(o."checkOut", '') IS NOT NULL
                AND DATE(o."checkOut") >= ($2::date - 1)
                AND DATE(o."scheduledAt") <= ($2::date + 1)
              )
            )
            ${bookingStaffClause}
          ORDER BY o."scheduledAt" ASC
        `,
        bookingParams,
      ),
    ]);

    const bookingMap = Object.fromEntries(
      bookingRows.rows.map((row) => [
        row.resourceId,
        {
          bookingsToday: Number(row.bookingsToday || 0),
          bookingsTotal: Number(row.bookingsTotal || 0),
        },
      ]),
    );

    const liveBookingMap = {};

    for (const row of liveBookingRows.rows) {
      if (!liveBookingMap[row.resourceId]) liveBookingMap[row.resourceId] = [];
      liveBookingMap[row.resourceId].push(row);
    }

    return json({
      hasResources: true,
      resources: resourceRows.rows.map((resource) => ({
        ...resource,
        bookingsToday: bookingMap[resource.id]?.bookingsToday || 0,
        bookingsTotal: bookingMap[resource.id]?.bookingsTotal || 0,
        todayBookings: liveBookingMap[resource.id] || [],
      })),
    });
  } catch (e) {
    console.error("Resources list error:", e);
    return err("Failed to load resources", 500);
  }
}

/**
 * POST /api/business/resources - create a resource.
 *
 * Body: { name, type?, zone?, capacity?, orderIndex? }
 */
export async function POST(request) {
  const { user, error } = await requireModule(request, "resources", "resources", "create");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const modules = await getTenantEnabledModules(user.tenantId);

    if (!modules.includes("resources")) {
      return err("Upgrade your plan to manage resources", 403);
    }

    const body = await request.json();

    const name = String(body.name || "").trim();

    if (!name) {
      return err("Resource name is required", 400);
    }

    const type = String(body.type || "table")
      .trim()
      .toLowerCase();

    if (!RESOURCE_TYPES.includes(type)) {
      return err("Invalid resource type", 400);
    }

    const capacity = Math.max(1, Math.trunc(Number(body.capacity || 1)));

    /*
     * How many identical units this row represents. Tables/seats are 1;
     * a room type can hold several rooms (e.g. 5 Deluxe Rooms).
     */
    const stockQty = Math.max(1, Math.trunc(Number(body.stockQty || 1)));

    const price = Math.max(0, Number(body.price || 0) || 0);

    /*
     * Optional free text + amenity chips shown on the storefront room
     * card. Shared with the PATCH route so both write boundaries agree on
     * trimming, de-duplication and caps.
     */
    const description = normalizeResourceDescription(body.description);

    const amenities = normalizeResourceAmenities(body.amenities);

    /*
     * Photo gallery: array of Cloudinary URLs from the image upload
     * endpoint. Malformed entries are dropped defensively.
     */
    const images = Array.isArray(body.images)
      ? body.images
          .filter((src) => typeof src === "string" && src.trim())
          .map((src) => src.trim())
          .slice(0, 8)
      : [];

    /*
     * Optional outlet binding - validated to belong to this tenant.
     */
    let outletId = null;

    if (body.outletId) {
      const { rows: outletRows } = await db.query(
        `
          SELECT id FROM outlets
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [String(body.outletId), user.tenantId],
      );

      outletId = outletRows[0]?.id || null;
    }

    const id = uuid();

    await db.query(
      `
        INSERT INTO resources (
          id, "tenantId", name, type, zone, capacity, "stockQty", price, images,
          description, amenities, "outletId", "orderIndex", "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb,
                $10, $11::jsonb, $12, $13, $14)
      `,
      [
        id,
        user.tenantId,
        name,
        type,
        String(body.zone || "").trim() || null,
        capacity,
        stockQty,
        price,
        JSON.stringify(images),
        description,
        JSON.stringify(amenities),
        outletId,
        Math.max(0, Math.trunc(Number(body.orderIndex || 0))),
        new Date().toISOString(),
      ],
    );

    return json(
      {
        success: true,
        resource: {
          id,
          name,
          type,
          zone: body.zone || null,
          capacity,
          stockQty,
          price,
          images,
          description,
          amenities,
          outletId,
        },
      },
      201,
    );
  } catch (e) {
    console.error("Resource create error:", e);
    return err("Failed to create resource", 500);
  }
}
