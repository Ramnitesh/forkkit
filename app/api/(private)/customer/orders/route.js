import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { phoneLookupDigits } from "@/lib/core/phone";

import { json, err } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { createInvoiceForOrder } from "@/lib/orders/invoices";

/*
 * An order gets exactly one invoice (unique index on invoices."orderId"),
 * created automatically when the order is completed. Joined in as a LATERAL
 * so a completed order can offer a direct link to its invoice - the same
 * join the business order list uses, for the same reason.
 *
 * This is interpolated IMMEDIATELY AFTER `FROM orders`, never appended to the
 * end of the statement. It used to be concatenated after the LIMIT clause,
 * which built `... LIMIT 50 LEFT JOIN LATERAL (...)` - a syntax error, so
 * every request 500'd and the storefront rendered the failure as "No orders
 * yet." Compare `FROM orders ${INVOICE_JOIN} WHERE ...` in
 * app/api/(private)/business/orders/route.js.
 *
 * The subquery aliases its three columns to invoiceId/invoiceNumber/
 * invoiceStatus rather than id/number/status. A LATERAL join puts those
 * names in the same scope as the orders columns the projection selects
 * unqualified, and `id` / `status` would then be ambiguous. This is why the
 * business route aliases the same way - keep the two in step.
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

/**
 * GET /api/customer/orders
 *
 * Order history for the logged-in storefront customer. Orders placed before
 * the account existed were stored without a customerId, so they are picked
 * up by matching the phone captured on the order against the one on the
 * verified token.
 *
 * The phone match runs through `normalizePhone` on BOTH sides, because the
 * stored value is whatever text sat in `orders.customer->>'phone'` when the
 * order was written. Older builds wrote the raw string the customer typed
 * ("+91 87698 86969"), so comparing it to a normalized token value dropped
 * orders that were demonstrably the same person's.
 *
 * Supports ?limit= (default 20) and ?status= filter.
 */
export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const url = new URL(request.url);

    const limit = Math.min(
      Math.max(Number(url.searchParams.get("limit")) || 20, 1),
      100,
    );

    const status = url.searchParams.get("status");

    const params = [
      customer.tenantId,
      customer.customerId,
      phoneLookupDigits(customer.phone),
    ];

    let statusClause = "";

    if (status) {
      params.push(String(status));
      statusClause = ` AND status = $${params.length}`;
    }

    /*
     * Older completed orders can be missing their invoice (the creation step
     * used to be gated on a paid feature, or failed silently on completion).
     * Backfill them before the LATERAL join runs so the account screen can
     * show the same View invoice link for every paid order.
     */
    const { rows: needsInvoice } = await db.query(
      `
        SELECT o.id
        FROM orders o
        LEFT JOIN invoices i
          ON i."orderId" = o.id
         AND i."tenantId" = o."tenantId"
         AND i."docType" <> 'credit_note'
        WHERE o."tenantId" = $1
          AND (
            o."customerId" = $2
            OR (
              o."customerId" IS NULL
              AND cardinality($3::text[]) > 0
              AND regexp_replace(coalesce(o.customer->>'phone', ''), '\\D', '', 'g') = ANY($3::text[])
            )
          )
          AND o.status = 'completed'
          AND i.id IS NULL
        ORDER BY o."createdAt" DESC
        LIMIT ${limit}
      `,
      [customer.tenantId, customer.customerId, phoneLookupDigits(customer.phone)],
    );

    for (const row of needsInvoice) {
      try {
        await createInvoiceForOrder(customer.tenantId, row.id);
      } catch (invoiceError) {
        console.error("Invoice backfill failed:", invoiceError);
      }
    }

    const { rows } = await db.query(
      `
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
          total,
          "paymentType",
          "paymentAmount",
          "paymentStatus",
          "paymentScreenshot",
          "scheduledAt",
          "trackingNote",
          "checkOut",
          nights,
          "createdAt",
          inv."invoiceId",
          inv."invoiceNumber",
          inv."invoiceStatus"
        FROM orders
        ${INVOICE_JOIN}
        WHERE "tenantId" = $1
          AND (
            "customerId" = $2
            OR (
              "customerId" IS NULL
              AND cardinality($3::text[]) > 0
              AND regexp_replace(coalesce(customer->>'phone', ''), '\\D', '', 'g') = ANY($3::text[])
            )
          )
          ${statusClause}
        ORDER BY "createdAt" DESC
        LIMIT ${limit}
      `,
      params,
    );

    return json({
      /*
       * Normalized on the way out so a row written before the booking
       * route stored canonical lines (`{ name, price }` - no qty, no
       * unitPrice) still prints "1 × Haircut & Styling" here instead of
       * "undefined × ...", and its item count is a count rather than
       * zero. See lib/orders/order-items.js.
       */
      orders: rows.map((row) => ({
        ...row,
        items: normalizeOrderItems(row.items),
        subtotal: Number(row.subtotal || 0),
        deliveryFee: Number(row.deliveryFee || 0),
        total: Number(row.total || 0),
      })),
    });
  } catch (e) {
    console.error("Customer order history error:", e);
    return err("Failed to load order history", 500);
  }
}
