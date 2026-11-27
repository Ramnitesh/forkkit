import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { getStaffRecordScope } from "@/lib/staff-access";
import {
  makeUnmappedResource,
  UNMAPPED_RESOURCE_ID,
} from "@/lib/resource-details";

/**
 * GET /api/business/resources/:id/bookings
 *
 * Every booking attached to one resource, across all dates. This is the
 * resource-first view of the Orders & Appointments page: click a table,
 * room, chair or bed and see the whole reservation history for it.
 *
 * The read spans both sides of the transition:
 *
 *   - bookings created in the new layer are read from `bookings`, with
 *     their linked orders aggregated into one row;
 *   - booking-like orders created before the write path switched still
 *     have `orders.bookingId IS NULL`, so they are included directly.
 *
 * That means the tab keeps showing live records even while the public
 * booking/order routes are still being migrated.
 *
 * Staff visibility is enforced here, not in the UI. A staff member sees
 * only bookings assigned to them; owners and managers see everything.
 */
export async function GET(request, { params }) {
  const { user, error } = await requireModule(
    request,
    /* One feature covers bookings and the resources behind them. */
    "bookings",
    "orders",
    "read",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    const resourceId = String(id || "").trim();

    if (!resourceId) return err("Resource not found", 404);

    /*
     * The directory's "Other / Unmapped" card is a virtual resource. It
     * opens the same panel as a real table/room, but its rows are the
     * bookings that have no resource link at all.
     */
    const isUnmapped = resourceId === UNMAPPED_RESOURCE_ID;

    let resource;

    if (isUnmapped) {
      resource = makeUnmappedResource();
    } else {
      const { rows: resourceRows } = await db.query(
        `
          SELECT
            id,
            name,
            type,
            zone,
            capacity,
            "stockQty",
            price,
            images,
            description,
            amenities,
            "isActive"
          FROM resources
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [resourceId, user.tenantId],
      );

      resource = resourceRows[0];

      if (!resource) return err("Resource not found", 404);
    }

    const staffScopeId = await getStaffRecordScope(user);

    const linkedResourcePredicate = isUnmapped
      ? `b."resourceId" IS NULL
          AND NOT EXISTS (
            SELECT 1
            FROM booking_resources br
            WHERE br."bookingId" = b.id
              AND br."tenantId" = b."tenantId"
          )`
      : `(
          b."resourceId" = $2
          OR EXISTS (
            SELECT 1
            FROM booking_resources br
            WHERE br."bookingId" = b.id
              AND br."resourceId" = $2
          )
        )`;

    const unlinkedOrderPredicate = isUnmapped
      ? `o."resourceId" IS NULL`
      : `o."resourceId" = $2`;

    /*
     * The virtual resource has no resource id to bind. Keep the staff-scope
     * filter on $3 for real resources, but shift it to $2 for unmapped so
     * Postgres never sees a declared-but-unused parameter.
     */
    const staffParam = isUnmapped ? "$2" : "$3";
    const queryParams = isUnmapped
      ? [user.tenantId, staffScopeId]
      : [user.tenantId, resourceId, staffScopeId];

    /*
     * `COALESCE(b.customer, o.customer)` keeps the booking snapshot when
     * it exists; older/standalone orders contribute their own snapshot.
     * The linked-order lateral aggregates every order on the booking, so
     * a reservation with an initial charge plus extras still appears once.
     */
    const { rows } = await db.query(
      `
        WITH linked AS (
          SELECT
            b.id AS "bookingId",
            b."resourceId",
            b."customerId",
            COALESCE(b.customer, o.customer) AS customer,
            COALESCE(b."scheduledAt", o."scheduledAt") AS "scheduledAt",
            COALESCE(b."checkOut", o."checkOut") AS "checkOut",
            COALESCE(b.nights, o.nights) AS nights,
            COALESCE(
              b.guests,
              CASE
                WHEN (o.customer->>'guests') ~ '^[0-9]+$'
                  THEN (o.customer->>'guests')::int
                ELSE NULL
              END
            ) AS guests,
            b.status AS "bookingStatus",
            COALESCE(b."assignedStaffId", o."orderAssignedStaffId") AS "assignedStaffId",
            b."bookingType",
            b.notes,
            b.occasion,
            b."createdAt",
            o."orderId",
            o."orderStatus",
            o."paymentStatus",
            o."orderTotal",
            o."bookingPrice",
            o."orderCount",
            o.orders,
            o.items,
            o.mode,
            (
              SELECT json_agg(
                json_build_object(
                  'id', r.id,
                  'name', r.name,
                  'type', r.type,
                  'zone', r.zone
                )
                ORDER BY br."createdAt" ASC, r.name ASC
              )
              FROM booking_resources br
              JOIN resources r
                ON r.id = br."resourceId"
               AND r."tenantId" = b."tenantId"
              WHERE br."bookingId" = b.id
            ) AS resources
          FROM bookings b
          LEFT JOIN LATERAL (
            SELECT
              COUNT(*)::int AS "orderCount",
              COALESCE(SUM(total), 0) AS "orderTotal",
              COALESCE((array_agg(total ORDER BY "createdAt" ASC))[1], 0) AS "bookingPrice",
              json_agg(
                json_build_object(
                  'id', id,
                  'status', status,
                  'paymentStatus', "paymentStatus",
                  'total', total,
                  'createdAt', "createdAt",
                  'mode', mode
                )
                ORDER BY "createdAt" ASC
              ) AS orders,
              (array_agg(customer ORDER BY "createdAt" ASC))[1] AS customer,
              (array_agg("scheduledAt" ORDER BY "createdAt" ASC))[1] AS "scheduledAt",
              (array_agg("checkOut" ORDER BY "createdAt" ASC))[1] AS "checkOut",
              (array_agg(nights ORDER BY "createdAt" ASC))[1] AS nights,
              (array_agg(id ORDER BY "createdAt" ASC))[1] AS "orderId",
              (array_agg(status ORDER BY "createdAt" ASC))[1] AS "orderStatus",
              (array_agg("paymentStatus" ORDER BY "createdAt" ASC))[1] AS "paymentStatus",
              (array_agg("assignedStaffId" ORDER BY "createdAt" ASC))[1] AS "orderAssignedStaffId",
              (array_agg(items ORDER BY "createdAt" ASC))[1] AS items,
              (array_agg(mode ORDER BY "createdAt" ASC))[1] AS mode
            FROM orders
            WHERE "tenantId" = b."tenantId"
              AND "bookingId" = b.id
          ) o ON TRUE
          WHERE b."tenantId" = $1
            AND (${linkedResourcePredicate})
        ),
        unlinked AS (
          SELECT
            NULL::text AS "bookingId",
            o."resourceId",
            o."customerId",
            o.customer,
            o."scheduledAt",
            o."checkOut",
            o.nights,
            CASE
              WHEN (o.customer->>'guests') ~ '^[0-9]+$'
                THEN (o.customer->>'guests')::int
              ELSE NULL
            END AS guests,
            o.status AS "bookingStatus",
            o."assignedStaffId",
            NULL::text AS "bookingType",
            o.notes,
            o.occasion,
            o."createdAt",
            o.id AS "orderId",
            o.status AS "orderStatus",
            o."paymentStatus",
            o.total AS "orderTotal",
            o.total AS "bookingPrice",
            1 AS "orderCount",
            json_build_array(
              json_build_object(
                'id', o.id,
                'status', o.status,
                'paymentStatus', o."paymentStatus",
                'total', o.total,
                'createdAt', o."createdAt",
                'mode', o.mode
              )
            ) AS orders,
            o.items,
            o.mode,
            CASE
              WHEN o."resourceId" IS NOT NULL
                THEN json_build_array(
                  json_build_object(
                    'id', o."resourceId",
                    'name', r.name,
                    'type', r.type,
                    'zone', r.zone
                  )
                )
              ELSE '[]'::json
            END AS resources
          FROM orders o
          LEFT JOIN resources r
            ON r.id = o."resourceId"
           AND r."tenantId" = o."tenantId"
          WHERE o."tenantId" = $1
            AND (${unlinkedOrderPredicate})
            AND o."bookingId" IS NULL
            AND (
              LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
              OR (
                LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
                AND NULLIF(o."scheduledAt", '') IS NOT NULL
              )
            )
        ),
        combined AS (
          SELECT * FROM linked
          UNION ALL
          SELECT * FROM unlinked
        )
        SELECT *
        FROM combined
        WHERE (${staffParam}::text IS NULL OR "assignedStaffId" = ${staffParam}::text)
        ORDER BY COALESCE("scheduledAt", "createdAt") DESC
      `,
      queryParams,
    );

    return json({
      resource,
      bookings: rows.map((row) => ({
        ...row,
        status: row.bookingStatus || row.orderStatus || "pending",
        mode:
          row.mode ||
          (row.bookingType === "appointment" ? "appointment" : "booking"),
        orderTotal: Number(row.orderTotal || 0),
        bookingPrice: Number(row.bookingPrice || 0),
        orderCount: Number(row.orderCount || 0),
        orders: Array.isArray(row.orders) ? row.orders : [],
        resources:
          Array.isArray(row.resources) && row.resources.length > 0
            ? row.resources
            : row.resourceId
              ? [
                  {
                    id: resource.id,
                    name: resource.name,
                    type: resource.type,
                    zone: resource.zone,
                  },
                ]
              : [],
      })),
      staffScoped: Boolean(staffScopeId),
    });
  } catch (e) {
    console.error("Resource bookings error:", e);
    return err("Failed to load bookings for this resource", 500);
  }
}
