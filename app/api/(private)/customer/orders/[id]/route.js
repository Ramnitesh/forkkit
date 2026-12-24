import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { phoneLookupDigits } from "@/lib/core/phone";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import { logOrderEvent, ORDER_EVENT_TYPES } from "@/lib/orders/order-events";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { createInvoiceForOrder } from "@/lib/orders/invoices";
import { syncProductStockForOrder } from "@/lib/orders/inventory";
import {
  createCustomerNotification,
  createNotification,
} from "@/lib/messaging/notifications";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/*
 * The single-order twin of the list join in
 * app/api/(private)/customer/orders/route.js. Kept in step deliberately: the
 * detail page shows the same invoice link the list does, and both must resolve
 * the same row for the same order.
 */
const INVOICE_JOIN = `
  LEFT JOIN LATERAL (
    SELECT i.id AS "invoiceId", i.number AS "invoiceNumber", i.status AS "invoiceStatus"
    FROM invoices i
    WHERE i."orderId" = orders.id
      AND i."tenantId" = orders."tenantId"
      AND i."docType" <> 'credit_note'
    ORDER BY (i.status = 'issued') DESC, i."issuedAt" DESC
    LIMIT 1
  ) inv ON TRUE
`;

/*
 * The customer may have requested a team member at checkout. Resolve the name
 * server-side so the order row keeps only the id and the detail page never has
 * to call the staff endpoint (which is intentionally not customer-facing).
 */
const STAFF_JOIN = `
  LEFT JOIN LATERAL (
    SELECT u.name AS "staffName"
    FROM users u
    WHERE u.id = orders."assignedStaffId"
      AND u."tenantId" = orders."tenantId"
    LIMIT 1
  ) st ON TRUE
`;

const ORDER_QUERY = `
  SELECT
    id,
    mode,
    status,
    items,
    customer,
    subtotal,
    "deliveryFee",
    "membershipDiscount",
    "membershipApplied",
    "membershipItems",
    "membershipWalletPaid",
    "walletApplied",
    "discount",
    "pointsRedeemed",
    "pointsEarned",
    "manualDiscount",
    "taxAmount",
    "paymentSource",
    "paymentAmount",
    total,
    "paymentType",
    "paymentStatus",
    "paymentScreenshot",
    "scheduledAt",
    "assignedStaffId",
    st."staffName",
    occasion,
    "cakeMessage",
    notes,
    "trackingNote",
    "checkOut",
    nights,
    "createdAt",
    inv."invoiceId",
    inv."invoiceNumber",
    inv."invoiceStatus"
  FROM orders
  ${INVOICE_JOIN}
  ${STAFF_JOIN}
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
`;

/**
 * GET /api/customer/orders/:id
 *
 * One order, for the customer's own detail page. Scoped exactly like the PATCH
 * below (id + tenant + ownership, with the legacy phone fallback).
 */
export async function GET(request, { params }) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    const phone = phoneLookupDigits(customer.phone);

    const queryParams = [id, customer.tenantId, customer.customerId, phone];

    let { rows } = await db.query(ORDER_QUERY, queryParams);

    let order = rows[0];

    if (!order) {
      return err("Order not found", 404);
    }

    /*
     * Same backfill as the customer order list: a completed order from before
     * the always-on invoice fix must still produce a document for the customer.
     */
    if (
      String(order.status).toLowerCase() === "completed" &&
      !order.invoiceId
    ) {
      try {
        await createInvoiceForOrder(customer.tenantId, order.id);
      } catch (invoiceError) {
        console.error("Invoice backfill failed:", invoiceError);
      }

      ({ rows } = await db.query(ORDER_QUERY, queryParams));
      order = rows[0] || order;
    }

    return json({
      order: {
        ...order,
        items: normalizeOrderItems(order.items),
        subtotal: Number(order.subtotal || 0),
        deliveryFee: Number(order.deliveryFee || 0),
        total: Number(order.total || 0),
      },
    });
  } catch (e) {
    console.error("Customer order fetch error:", e);

    return err("Failed to load the order", 500);
  }
}

/**
 * PATCH /api/customer/orders/:id
 *
 * The one mutation a storefront customer may make to their own record: cancel
 * it while it is still unconfirmed. Once the business has acted on it
 * (`confirmed` and beyond) cancellation is theirs, not the customer's.
 *
 * Scoped three ways - id, tenant and ownership - so a customer can never touch
 * another store's order, or another customer's order in the same store.
 * Ownership mirrors GET /api/customer/orders: an explicit `customerId` match,
 * or (for orders placed before the account existed) a normalized-phone match.
 *
 * Cancelling a genuinely unconfirmed record moves no money: anything with a
 * recorded payment or a wallet/membership draw is refused here and handed to
 * the business, because returning that money is not a customer action.
 */
export async function PATCH(request, { params }) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    const body = await request.json().catch(() => ({}));
    const invalid = refuseBody(privateBodies.customerOrderAction, body);
    if (invalid) return invalid;

    if (String(body.action || "cancel").toLowerCase() !== "cancel") {
      return err("Unsupported action", 400);
    }

    const phone = phoneLookupDigits(customer.phone);

    const { rows } = await db.query(
      `
        SELECT
          id,
          mode,
          status,
          customer->>'name' AS "customerName",
          total,
          "paymentStatus",
          "walletApplied",
          "membershipWalletPaid"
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
      [id, customer.tenantId, customer.customerId, phone],
    );

    const order = rows[0];

    if (!order) {
      return err("Order not found", 404);
    }

    const status = String(order.status || "").toLowerCase();

    if (status === "cancelled") {
      return json({ success: true, alreadyCancelled: true });
    }

    if (status !== "pending") {
      return err(
        "This order can no longer be cancelled - please contact the business.",
        409,
      );
    }

    const hasMoney =
      Number(order.walletApplied || 0) > 0 ||
      Number(order.membershipWalletPaid || 0) > 0 ||
      String(order.paymentStatus || "").toLowerCase() === "paid";

    if (hasMoney) {
      return err(
        "A payment has already been recorded on this order - please contact the business to cancel it.",
        409,
      );
    }

    await db.query(
      `
        UPDATE orders
        SET status = 'cancelled'
        WHERE id = $1 AND "tenantId" = $2
      `,
      [id, customer.tenantId],
    );

    try {
      await syncProductStockForOrder(customer.tenantId, id);
    } catch (stockError) {
      console.error("Product stock update failed:", stockError);
    }

    await logOrderEvent({
      tenantId: customer.tenantId,
      orderId: id,
      eventType: ORDER_EVENT_TYPES.status_changed,
      summary: "Cancelled by the customer from their account",
      detail: {
        before: order.status || null,
        after: "cancelled",
        by: "customer",
      },
    });

    const customerName = order.customerName || "Customer";
    const orderRef = id.slice(0, 8).toUpperCase();
    const recordType =
      String(order.mode || "").toLowerCase() === "booking"
        ? "booking"
        : "order";

    await createNotification(customer.tenantId, {
      type: "cancellation",
      orderId: id,
      title: `${customerName} cancelled ${recordType} #${orderRef}`,
      body: `A customer cancelled their pending ${recordType}.`,
      link: `/business/orders?view=pos&orderId=${id}`,
      meta: {
        customer: customerName,
        orderRef,
        recordType,
        total: Number(order.total || 0),
        status: "cancelled",
      },
    });

    await createCustomerNotification(customer.tenantId, customer.customerId, {
      orderId: id,
      type: "cancellation",
      title: `${recordType === "booking" ? "Booking" : "Order"} cancelled`,
      body: `Your ${recordType} #${orderRef} has been cancelled.`,
      link: `/account/order/${id}`,
    });

    return json({ success: true });
  } catch (e) {
    console.error("Customer order cancel error:", e);
    return err("Failed to cancel the order", 500);
  }
}
