import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { phoneLookupDigits } from "@/lib/core/phone";

import { json, err, jsonValue, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import { canRequestReturn, OPEN_RETURN_STATUSES } from "@/lib/business/return-settings";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { createCustomerNotification } from "@/lib/messaging/notifications";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/*
 * Return requests, customer side.
 *
 * A customer may ask to send a delivered order back; the business answers on
 * its own Returns page. Ownership is scoped exactly like
 * /api/customer/orders - an explicit `customerId` match, or (for orders placed
 * before the account existed) a normalized-phone match - so a customer can
 * only ever see or create requests against their own orders in their own
 * store. Eligibility (returns enabled, delivered, inside the window) is
 * decided by the shared lib/business/return-settings resolver so this handler and the
 * order page cannot disagree.
 */

const OPEN_STATUSES = OPEN_RETURN_STATUSES;

/** An order the caller owns, or null. */
async function ownedOrder(db, { id, tenantId, customerId, phone }) {
  const { rows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        status,
        "createdAt",
        items,
        customer,
        "customerId"
      FROM orders
      WHERE id = $1
        AND "tenantId" = $2
        AND (
          "customerId" = $3
          OR (
            "customerId" IS NULL
            AND cardinality($4::text[]) > 0
            AND regexp_replace(coalesce(customer->>'phone', ''), '\\D', '', 'g') = ANY($4::text[])
          )
        )
      LIMIT 1
    `,
    [id, tenantId, customerId, phone],
  );

  return rows[0] || null;
}

/** GET /api/customer/returns[?orderId=] - the caller's return requests. */
export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const phone = phoneLookupDigits(customer.phone);

    const { searchParams } = new URL(request.url);

    const orderId = String(searchParams.get("orderId") || "").trim();

    const { rows } = await db.query(
      `
        SELECT
          id,
          "orderId",
          status,
          reason,
          note,
          "resolutionNote",
          items,
          "createdAt",
          "updatedAt"
        FROM return_requests
        WHERE "tenantId" = $1
          AND (
            "customerId" = $2
            OR (
              "customerId" IS NULL
              AND cardinality($3::text[]) > 0
              AND regexp_replace(coalesce(customer->>'phone', ''), '\\D', '', 'g') = ANY($3::text[])
            )
          )
          ${orderId ? 'AND "orderId" = $4' : ""}
        ORDER BY "createdAt" DESC
      `,
      orderId
        ? [customer.tenantId, customer.customerId, phone, orderId]
        : [customer.tenantId, customer.customerId, phone],
    );

    return json({
      returns: rows.map((row) => ({
        ...row,
        items: normalizeOrderItems(row.items),
      })),
    });
  } catch (e) {
    console.error("Customer returns load error:", e);

    return err("Failed to load return requests", 500);
  }
}

/**
 * POST /api/customer/returns
 *
 * Body: `{ orderId, reason, note? }`. The items are snapshotted from the
 * order at request time, so the business sees what was actually bought even
 * if the order is edited later.
 */
export async function POST(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json().catch(() => ({}));
    const invalid = refuseBody(privateBodies.customerReturn, body);
    if (invalid) return invalid;

    const orderId = String(body.orderId || "").trim();

    if (!orderId) {
      return err("An order is required to request a return", 400);
    }

    const phone = phoneLookupDigits(customer.phone);

    const order = await ownedOrder(db, {
      id: orderId,
      tenantId: customer.tenantId,
      customerId: customer.customerId,
      phone,
    });

    if (!order) {
      return err("Order not found", 404);
    }

    const reason = String(body.reason || "")
      .trim()
      .slice(0, 240);

    if (!reason) {
      return err("Please tell us why you want to return this order", 400);
    }

    const note = String(body.note || "")
      .trim()
      .slice(0, 1000);

    const { rows: tenantRows } = await db.query(
      `SELECT slug, "returnSettings" FROM tenants WHERE id = $1 LIMIT 1`,
      [customer.tenantId],
    );

    const tenant = tenantRows[0] || null;

    const eligibility = canRequestReturn(order, tenant);

    if (!eligibility.allowed) {
      return err(eligibility.reason, 409);
    }

    const { rows: openRows } = await db.query(
      `
        SELECT id
        FROM return_requests
        WHERE "tenantId" = $1
          AND "orderId" = $2
          AND status = ANY($3)
        LIMIT 1
      `,
      [customer.tenantId, order.id, OPEN_STATUSES],
    );

    if (openRows[0]) {
      return err("A return request is already open for this order.", 409);
    }

    const now = new Date().toISOString();

    const id = crypto.randomUUID();

    const insert = await db.query(
      `
        INSERT INTO return_requests (
          id, "tenantId", "tenantSlug", "orderId", "customerId",
          customer, items, reason, note, status, "createdAt", "updatedAt"
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'requested',$10,$10)
        RETURNING id, status, "createdAt"
      `,
      [
        id,
        customer.tenantId,
        tenant?.slug || null,
        order.id,
        order.customerId || customer.customerId || null,
        jsonValue(order.customer),
        jsonValue(normalizeOrderItems(order.items)),
        reason,
        note,
        now,
      ],
    );

    await createCustomerNotification(customer.tenantId, customer.customerId, {
      orderId: order.id,
      type: "order",
      title: "Return request submitted",
      body: `Your return request for order #${order.id.slice(0, 8).toUpperCase()} has been sent to the store.`,
      link: `/account/order/${order.id}`,
    });

    return json({ success: true, request: insert.rows[0] }, 201);
  } catch (e) {
    console.error("Customer return create error:", e);

    return err("Failed to create the return request", 500);
  }
}
