/*
 * What the business order route reads back: the record as the edit screen
 * expects it, and the values it compares an edit against.
 */

/*
 * An order gets exactly one invoice (unique index on invoices."orderId"),
 * created automatically when the order is completed. Selected as a LATERAL
 * so the unqualified column list below stays valid - the aliases here
 * deliberately avoid colliding with the orders column names.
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

export const ORDER_PROJECTION = `
  SELECT
    id,
    "tenantId",
    "tenantSlug",
    "outletId",
    "customerId",
    customer,
    mode,
    "scheduledAt",
    occasion,
    "cakeMessage",
    "trackingNote",
    notes,
    items,
    subtotal,
    "deliveryFee",
    total,
    status,
    "paymentType",
    "paymentAmount",
    "paymentStatus",
    "paymentScreenshot",
    "walletApplied",
    "membershipWalletPaid",
    "pointsRedeemed",
    "pointsEarned",
    "discount",
    "assignedStaffId",
    "resourceId",
    "bookingId",
    "membershipApplied",
    "membershipItems",
    "membershipEligibleAmount",
    "membershipDiscount",
    "membershipPlanId",
    "membershipId",
    "manualDiscount",
    "taxRate",
    "taxAmount",
    "docTypeOverride",
    "buyerGstin",
    "payments",
    "duesCollected",
    "paidItems",
    "token",
    "tokenDate",
    "tokenNumber",
    "deliveryFee",
    "paymentSource",
    "checkOut",
    nights,
    "createdAt",
    COALESCE(
      (
        SELECT json_agg(
          br."resourceId"
          ORDER BY br."createdAt" ASC, br."resourceId" ASC
        )
        FROM booking_resources br
        WHERE br."bookingId" = orders."bookingId"
          AND br."tenantId" = orders."tenantId"
      ),
      CASE
        WHEN orders."resourceId" IS NOT NULL
          THEN json_build_array(orders."resourceId")
        ELSE NULL
      END
    ) AS "resourceIds",
    COALESCE(
      (
        SELECT json_object_agg(
          br."resourceId",
          COALESCE(br.quantity, 1)
        )
        FROM booking_resources br
        WHERE br."bookingId" = orders."bookingId"
          AND br."tenantId" = orders."tenantId"
      ),
      CASE
        WHEN orders."resourceId" IS NOT NULL
          THEN json_build_object(
            orders."resourceId",
            COALESCE(
              (orders.customer->'resourceQuantities'->>orders."resourceId")::int,
              1
            )
          )
        ELSE NULL
      END
    ) AS "resourceQuantities",
    inv."invoiceId",
    inv."invoiceNumber",
    inv."invoiceStatus"
  FROM orders${INVOICE_JOIN}
`;

/* The values an edit is compared against, read once before anything changes. */
export async function loadBeforeSnapshot(db, orderId, tenantId) {
  const { rows: beforeSnapshotRows } = await db.query(
    `
      SELECT
        status,
        mode,
        "customerId",
        customer,
        total,
        items,
        subtotal,
        "deliveryFee",
        "trackingNote",
        "walletApplied",
        "membershipWalletPaid",
        "pointsRedeemed",
        "pointsEarned",
        discount,
        "membershipId",
        "membershipPlanId",
        "membershipDiscount",
        "membershipApplied",
        "membershipItems",
        "membershipEligibleAmount",
        "manualDiscount",
        "taxRate",
        "taxAmount",
        "docTypeOverride",
        "buyerGstin",
        "payments",
        "duesCollected",
        "token",
        "tokenDate",
        "tokenNumber",
        "refundProcessed",
        "paymentType",
        "paymentAmount",
        "paymentStatus",
        "paymentSource",
        "scheduledAt",
        "assignedStaffId",
        "resourceId",
        "bookingId",
        notes,
        "outletId"
      FROM orders
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [orderId, tenantId],
  );

  return beforeSnapshotRows[0];
}
