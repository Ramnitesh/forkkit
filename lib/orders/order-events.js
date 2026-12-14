import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb";

/* =========================================================
   ORDER / BOOKING ACTIVITY HISTORY

   Append-only audit trail for a tenant's orders & bookings.
   Every meaningful change (status, payment, reschedule, staff
   assignment, items, customer) gets an event row so the dashboard
   can render a complete timeline per order.

   Logging is best-effort by design: it must never fail or block
   the main order write, so callers can `await logOrderEvent(...)`
   inside a try/catch or fire it without awaiting.
========================================================= */

export const ORDER_EVENT_TYPES = {
  created: "created",
  status_changed: "status_changed",
  payment_changed: "payment_changed",
  rescheduled: "rescheduled",
  staff_changed: "staff_changed",
  items_changed: "items_changed",
  customer_changed: "customer_changed",
  membership_changed: "membership_changed",
  note_changed: "note_changed",
  outlet_changed: "outlet_changed",
  resource_changed: "resource_changed",
  /*
   * A settled record put back to pending, deliberately.
   *
   * Its own type rather than `status_changed`, because it is the only event
   * that means money left and came back: the wallet, the membership run, the
   * invoice, the stock, the loyalty points and the lifetime spend all move.
   * Filing it as a status change is what made the old dropdown-driven path
   * invisible - the timeline said "status changed" while four other systems
   * were rewound.
   */
  record_reset: "record_reset",
};

/**
 * Record one event on an order.
 *
 * @param {object} input
 * @param {string} input.tenantId
 * @param {string} input.orderId
 * @param {string} input.eventType  - one of ORDER_EVENT_TYPES.
 * @param {string} [input.summary]  - human-readable line, e.g. "Status changed to completed".
 * @param {object} [input.detail]   - optional before/after snapshot (jsonb).
 * @param {object} [input.user]     - the API token payload ({ userId, name }).
 *
 * Never throws - failures are logged and swallowed.
 */
export async function logOrderEvent({
  tenantId,
  orderId,
  eventType,
  summary = "",
  detail = null,
  user = null,
}) {
  if (!tenantId || !orderId || !eventType) return;

  try {
    await ensureSchema();

    const db = getDb();

    const id = uuid();

    await db.query(
      `
        INSERT INTO order_events (
          id,
          "tenantId",
          "orderId",
          "eventType",
          summary,
          detail,
          "changedBy",
          "changedByName",
          "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        id,
        tenantId,
        orderId,
        eventType,
        String(summary || "").trim(),
        detail && typeof detail === "object"
          ? JSON.stringify(detail)
          : detail
            ? String(detail)
            : null,
        user?.userId || null,
        user?.name ? String(user.name).trim() : null,
        new Date().toISOString(),
      ],
    );
  } catch (error) {
    console.error("Order event logging failed:", error);
  }
}

/**
 * Load the activity timeline for one order (newest first).
 */
export async function getOrderEvents({ tenantId, orderId }) {
  if (!tenantId || !orderId) return [];

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT id, "eventType", summary, detail, "changedBy", "changedByName", "createdAt"
      FROM order_events
      WHERE "tenantId" = $1 AND "orderId" = $2
      ORDER BY "createdAt" DESC, id DESC
    `,
    [tenantId, orderId],
  );

  return rows || [];
}