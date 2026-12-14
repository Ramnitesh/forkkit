import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import {
  ACCOMMODATION_RESOURCE_LIMIT,
  isAccommodationBusiness,
} from "@/lib/bookings/accommodation";
import { getStaffRecordScope } from "@/lib/auth/staff-access";
import {
  makeUnmappedResource,
  normalizeResourceAmenities,
  normalizeResourceDescription,
} from "@/lib/bookings/resource-details";
import { resolveResourceAmenities } from "@/lib/bookings/resource-settings";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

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
  /*
   * Resource reads back both the Resources screen and the register's
   * booking flow. A staff member may hold orders access without the
   * separate resources grant; that must still let them attach a table,
   * room or chair to the booking they are creating.
   */
  const { user, error } = await requirePermission(
    request,
    ["resources", "orders"],
    "read",
  );

  if (error) return error;

  try {
    const db = getDb();

    const modules = await getTenantEnabledModules(user.tenantId);

    /*
     * Hotels and guest houses manage rooms here even before they activate
     * the bookings add-on. The rooms still render on the storefront (with a
     * WhatsApp enquiry instead of a live reservation).
     */
    const { rows: tenantRows } = await db.query(
      `SELECT template, industry, "resourceSettings" FROM tenants WHERE id = $1 LIMIT 1`,
      [user.tenantId],
    );

    const tenant = tenantRows[0] || {};

    const accommodation = isAccommodationBusiness(tenant);

    const resourceLimit = accommodation
      ? ACCOMMODATION_RESOURCE_LIMIT
      : null;

    const hasResources = modules.includes("bookings") || accommodation;

    if (!hasResources) {
      return json({ hasResources: false, resources: [], resourceLimit });
    }

    const today = new Date().toISOString().slice(0, 10);

    /*
     * Staff see the resource list, but the booking counters must follow
     * the same assignment scope as the records themselves. Owners and
     * managers (and every tenant without the teams feature) get the
     * unscoped totals.
     */
    const staffScopeId = await getStaffRecordScope(user);

    const bookingParams = [user.tenantId, today, staffScopeId || null];

    /*
     * Shared amenities are stored once per tenant and merged into each
     * card here, so the Resources screen can edit those labels without
     * rewriting every room row.
     */
    const resourceSettings = tenant.resourceSettings || null;

    const [
      resourceRows,
      bookingRows,
      liveBookingRows,
      unmappedRows,
    ] = await Promise.all([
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
          WITH resource_links AS (
            /*
             * Bookings hold the authoritative many-to-many resource list.
             * A booking that uses three tables must count once for each
             * table, because each card describes its own occupancy.
             */
            SELECT
              br."resourceId",
              COALESCE(br.quantity, 1)::int AS units,
              b."scheduledAt",
              COALESCE(b."assignedStaffId", o."assignedStaffId") AS "assignedStaffId"
            FROM bookings b
            JOIN booking_resources br
              ON br."bookingId" = b.id
             AND br."tenantId" = b."tenantId"
            LEFT JOIN LATERAL (
              SELECT "assignedStaffId"
              FROM orders
              WHERE "tenantId" = b."tenantId"
                AND "bookingId" = b.id
              ORDER BY "createdAt" ASC
              LIMIT 1
            ) o ON TRUE
            WHERE b."tenantId" = $1
              AND LOWER(COALESCE(b.status, '')) <> 'cancelled'

            UNION ALL

            /*
             * Records created before the write path switched still live
             * only on orders. They remain visible until backfilled.
             */
            SELECT
              o."resourceId",
              COALESCE(
                (o.customer->'resourceQuantities'->>o."resourceId")::int,
                1
              )::int AS units,
              o."scheduledAt",
              o."assignedStaffId"
            FROM orders o
            WHERE o."tenantId" = $1
              AND o."resourceId" IS NOT NULL
              AND o."bookingId" IS NULL
              AND LOWER(COALESCE(o.status, '')) <> 'cancelled'
              AND (
                LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
                OR (
                  LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
                  AND NULLIF(o."scheduledAt", '') IS NOT NULL
                )
              )
          )
          SELECT
            "resourceId",
            COALESCE(
              SUM(units) FILTER (
                WHERE DATE("scheduledAt") = $2::date
              ),
              0
            )::int AS "bookingsToday",
            COALESCE(SUM(units), 0)::int AS "bookingsTotal"
          FROM resource_links
          WHERE ($3::text IS NULL OR "assignedStaffId" = $3::text)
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
          WITH resource_links AS (
            SELECT
              br."resourceId",
              b.id AS "bookingId",
              b."scheduledAt",
              b."checkOut",
              b.nights,
              b.status,
              COALESCE(o.mode, b."bookingType", 'booking') AS mode,
              COALESCE(b.customer, o.customer) AS customer,
              o.items,
              COALESCE(o."orderTotal", 0) AS total,
              o."paymentStatus",
              COALESCE(b."assignedStaffId", o."assignedStaffId") AS "assignedStaffId",
              b."createdAt",
              b."updatedAt"
            FROM bookings b
            JOIN booking_resources br
              ON br."bookingId" = b.id
             AND br."tenantId" = b."tenantId"
            LEFT JOIN LATERAL (
              SELECT
                COALESCE(SUM(total), 0) AS "orderTotal",
                (array_agg(customer ORDER BY "createdAt" ASC))[1] AS customer,
                (array_agg(items ORDER BY "createdAt" ASC))[1] AS items,
                (array_agg("paymentStatus" ORDER BY "createdAt" ASC))[1] AS "paymentStatus",
                (array_agg(mode ORDER BY "createdAt" ASC))[1] AS mode,
                (array_agg("assignedStaffId" ORDER BY "createdAt" ASC))[1] AS "assignedStaffId"
              FROM orders
              WHERE "tenantId" = b."tenantId"
                AND "bookingId" = b.id
            ) o ON TRUE
            WHERE b."tenantId" = $1
              AND LOWER(COALESCE(b.status, '')) <> 'cancelled'

            UNION ALL

            SELECT
              o."resourceId",
              NULL::text AS "bookingId",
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
              o."createdAt",
              NULL::text AS "updatedAt"
            FROM orders o
            WHERE o."tenantId" = $1
              AND o."resourceId" IS NOT NULL
              AND o."bookingId" IS NULL
              AND LOWER(COALESCE(o.status, '')) <> 'cancelled'
              AND (
                LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
                OR (
                  LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
                  AND NULLIF(o."scheduledAt", '') IS NOT NULL
                )
              )
          )
          SELECT *
          FROM resource_links
          WHERE ($3::text IS NULL OR "assignedStaffId" = $3::text)
            AND (
              DATE("scheduledAt") BETWEEN ($2::date - 1) AND ($2::date + 1)
              OR (
                NULLIF("checkOut", '') IS NOT NULL
                AND DATE("checkOut") >= ($2::date - 1)
                AND DATE("scheduledAt") <= ($2::date + 1)
              )
            )
          ORDER BY "scheduledAt" ASC
        `,
        bookingParams,
      ),
      /*
       * The "Other / Unmapped" card. It covers both booking rows with no
       * resource link and legacy booking-like orders that never got one.
       * Counts follow the same staff scope and cancelled-record rule as the
       * real resource cards above.
       */
      db.query(
        `
          WITH unlinked AS (
            SELECT
              COALESCE(b."assignedStaffId", o."assignedStaffId") AS "assignedStaffId",
              b."scheduledAt"
            FROM bookings b
            LEFT JOIN LATERAL (
              SELECT "assignedStaffId"
              FROM orders
              WHERE "tenantId" = b."tenantId"
                AND "bookingId" = b.id
              ORDER BY "createdAt" ASC
              LIMIT 1
            ) o ON TRUE
            WHERE b."tenantId" = $1
              AND b."resourceId" IS NULL
              AND NOT EXISTS (
                SELECT 1
                FROM booking_resources br
                WHERE br."bookingId" = b.id
                  AND br."tenantId" = b."tenantId"
              )
              AND LOWER(COALESCE(b.status, '')) <> 'cancelled'

            UNION ALL

            SELECT
              o."assignedStaffId",
              o."scheduledAt"
            FROM orders o
            WHERE o."tenantId" = $1
              AND o."resourceId" IS NULL
              AND o."bookingId" IS NULL
              AND LOWER(COALESCE(o.status, '')) <> 'cancelled'
              AND (
                LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
                OR (
                  LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
                  AND NULLIF(o."scheduledAt", '') IS NOT NULL
                )
              )
          )
          SELECT
            COUNT(*) FILTER (
              WHERE DATE("scheduledAt") = $2::date
            )::int AS "bookingsToday",
            COUNT(*)::int AS "bookingsTotal"
          FROM unlinked
          WHERE ($3::text IS NULL OR "assignedStaffId" = $3::text)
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

    const unmappedCounts = unmappedRows.rows[0] || {};

    return json({
      hasResources: true,
      resourceLimit,
      resources: resourceRows.rows.map((resource) => ({
        ...resource,
        amenities: resolveResourceAmenities(resource, resourceSettings),
        bookingsToday: bookingMap[resource.id]?.bookingsToday || 0,
        bookingsTotal: bookingMap[resource.id]?.bookingsTotal || 0,
        todayBookings: liveBookingMap[resource.id] || [],
      })),
      unmapped: makeUnmappedResource({
        bookingsToday: Number(unmappedCounts.bookingsToday || 0),
        bookingsTotal: Number(unmappedCounts.bookingsTotal || 0),
      }),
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
  const { user, error } = await requirePermission(request, "resources", "create");

  if (error) return error;

  try {
    const db = getDb();

    /*
     * Hotels and guest houses manage rooms without the bookings add-on.
     * Everyone else still needs the full Bookings, Appointments &
     * Resources feature before they can create resources.
     */
    const { rows: tenantRows } = await db.query(
      `SELECT template, industry FROM tenants WHERE id = $1 LIMIT 1`,
      [user.tenantId],
    );

    const accommodation = isAccommodationBusiness(tenantRows[0]);

    if (!accommodation) {
      const modules = await getTenantEnabledModules(user.tenantId);

      if (!modules.includes("bookings")) {
        return err(
          "Enable Bookings, Appointments & Resources to manage resources",
          403,
        );
      }
    } else {
      /*
       * Hard cap: accommodation tenants can list at most
       * ACCOMMODATION_RESOURCE_LIMIT room types. Reject before parsing or
       * writing anything so the limit holds even for direct API calls.
       */
      const { rows: countRows } = await db.query(
        `SELECT COUNT(*)::int AS count FROM resources WHERE "tenantId" = $1`,
        [user.tenantId],
      );

      if (Number(countRows[0]?.count || 0) >= ACCOMMODATION_RESOURCE_LIMIT) {
        return err(
          `Hotels and guest houses can list up to ${ACCOMMODATION_RESOURCE_LIMIT} room types. Remove one to add another.`,
          409,
        );
      }
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.resource, body);
    if (invalid) return invalid;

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
