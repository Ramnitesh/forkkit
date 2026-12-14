/*
 * Creates booking rows for booking-like orders that predate the table.
 */
import { insertBookingResources } from "./booking-store.js";
import {
  normalizeBookingStatus,
  nullableText,
  positiveInteger,
  bookingGuests,
  legacyBookingType,
} from "./booking-fields.js";

const LEGACY_BOOKING_WHERE = `
  o."tenantId" IS NOT NULL
  AND o."bookingId" IS NULL
  AND (
    LOWER(TRIM(COALESCE(o.mode, ''))) IN ('booking', 'appointment', 'reservation')
    OR (
      LOWER(TRIM(COALESCE(o.mode, ''))) NOT IN ('pickup', 'delivery', 'dine-in')
      AND NULLIF(o."scheduledAt", '') IS NOT NULL
    )
  )
`;

/**
 * Backfill booking-like orders into the new `bookings` table.
 *
 * This is idempotent and runs from ensureSchema(). Existing order ids
 * are preserved; the generated booking id is deterministic
 * (`booking_<orderId>`) so a retry can safely resume without creating
 * a second booking for the same record.
 *
 * Returns the number of booking-like orders considered.
 */
export async function backfillBookings(db) {
  const { rows } = await db.query(
    `
      SELECT
        o.id,
        o."tenantId",
        o."tenantSlug",
        o."outletId",
        o."customerId",
        o.customer,
        o."resourceId",
        o."assignedStaffId",
        o."scheduledAt",
        o."checkOut",
        o.nights,
        o.status,
        o.mode,
        o.notes,
        o.occasion,
        o."createdAt",
        r.type AS "resourceType"
      FROM orders o
      LEFT JOIN resources r
        ON r.id = o."resourceId"
       AND r."tenantId" = o."tenantId"
      WHERE ${LEGACY_BOOKING_WHERE}
      ORDER BY o."createdAt" ASC
    `,
  );

  if (rows.length === 0) return 0;

  const write = async (connection) => {
    for (const row of rows) {
      const bookingId = `booking_${row.id}`;
      const createdAt = nullableText(row.createdAt) || new Date().toISOString();

      await connection.query(
        `
          INSERT INTO bookings (
            id,
            "tenantId",
            "tenantSlug",
            "outletId",
            "customerId",
            customer,
            "resourceId",
            "assignedStaffId",
            "scheduledAt",
            "checkOut",
            nights,
            guests,
            status,
            source,
            "bookingType",
            notes,
            occasion,
            "createdBy",
            "createdAt",
            "updatedAt"
          )
          VALUES (
            $1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12,
            $13, $14, $15, $16, $17, $18, $19, $20
          )
          ON CONFLICT (id) DO NOTHING
        `,
        [
          bookingId,
          row.tenantId,
          row.tenantSlug,
          row.outletId,
          row.customerId,
          row.customer ? JSON.stringify(row.customer) : null,
          row.resourceId,
          row.assignedStaffId,
          nullableText(row.scheduledAt),
          nullableText(row.checkOut),
          positiveInteger(row.nights),
          bookingGuests(row.customer),
          normalizeBookingStatus(row.status),
          "legacy_order",
          legacyBookingType(row),
          nullableText(row.notes),
          nullableText(row.occasion),
          null,
          createdAt,
          createdAt,
        ],
      );

      await insertBookingResources(connection, {
        bookingId,
        tenantId: row.tenantId,
        resourceIds: row.resourceId ? [row.resourceId] : [],
        createdAt,
      });

      await connection.query(
        `
          UPDATE orders
          SET "bookingId" = $1
          WHERE id = $2
            AND "tenantId" = $3
            AND "bookingId" IS NULL
        `,
        [bookingId, row.id, row.tenantId],
      );
    }
  };

  /*
   * Use a transaction when the caller gave us a pool. A bare Client
   * (e.g. a caller already inside a transaction) is used as-is.
   */
  if (typeof db.connect === "function") {
    const client = await db.connect();

    try {
      await client.query("BEGIN");
      await write(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } else {
    await write(db);
  }

  return rows.length;
}
