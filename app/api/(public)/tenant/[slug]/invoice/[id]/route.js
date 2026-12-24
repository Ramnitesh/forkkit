import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { getOrderPaymentState } from "@/lib/payments/order-payment-state";
import { outstandingRowsTotal } from "@/lib/payments/customer-outstanding";
import { sellerWithDesign } from "@/lib/orders/invoice-design";
import { loadInvoicePaymentSafe } from "@/lib/orders/invoice-receivables";

/**
 * GET /api/tenant/:slug/invoice/:id
 *
 * Public invoice payload for the customer-facing invoice page. The URL can
 * carry either the invoice id or its shorter per-tenant number, so anybody
 * holding a shared link can view (and print) it - no login or `key` needed.
 */
export async function GET(request, { params }) {
  try {
    await ensureSchema();

    const db = getDb();

    const { slug, id } = await params;

    const { rows } = await db.query(
      `
        SELECT i.*, t.slug AS "tenantSlug", ref.number AS "refInvoiceNumber"
        FROM invoices i
         JOIN tenants t ON t.id = i."tenantId"
         LEFT JOIN invoices ref
           ON ref.id = i."refInvoiceId" AND ref."tenantId" = i."tenantId"
         WHERE (i.id = $1 OR i.number = $1) AND t.slug = $2
        LIMIT 1
      `,
      [id, slug],
    );

    const invoice = rows[0];

    if (!invoice) {
      return err("Invoice not found", 404);
    }

    const suspended = await tenantSuspendedGuard(invoice.tenantId);

    if (suspended) return suspended;

    const { rows: tenantRows } = await db.query(
      `
        SELECT
          slug,
          name,
          tagline,
          address,
          phone,
          "whatsappNumber",
          email,
          logo,
          "primaryColor",
          template,
          industry,
          "storefrontSettings",
          "paymentSettings",
          "taxSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [invoice.tenantId],
    );

    const { rows: orderRows } = await db.query(
      `
        SELECT
          o."walletApplied",
          o."membershipWalletPaid",
          o."membershipId",
          o."membershipPlanId",
          o."membershipDiscount",
          o."paymentSource",
          o."paymentType",
          o."paymentAmount",
          o."paymentStatus",
          o.payments,
          o."duesCollected",
          o.status AS "orderStatus",
          o."pointsEarned",
          o."pointsRedeemed",
          o.discount AS "pointsDiscount",
          usage."balanceDraw" AS "membershipBalanceDraw",
          usage."discountAmount" AS "membershipDiscountUsed",
          usage."balanceBefore" AS "membershipBalanceBefore",
          usage."balanceAfter" AS "membershipBalanceAfter",
          plan.name AS "membershipPlanName",
          CASE
            WHEN membership.id IS NULL THEN NULL
            ELSE GREATEST(
              0,
              membership."amountPaid" - membership."discountReceived"
            )
          END AS "membershipBalanceRemaining"
        FROM orders o
        LEFT JOIN LATERAL (
          SELECT
            current_usage."membershipId",
            current_usage."planId",
            current_usage."balanceDraw",
            current_usage."discountAmount",
            CASE
              WHEN membership."amountPaid" IS NULL THEN NULL
              ELSE GREATEST(
                0,
                membership."amountPaid" - COALESCE((
                  SELECT SUM(prior."balanceDraw")
                  FROM membership_usages prior
                  WHERE prior."membershipId" = current_usage."membershipId"
                    AND (
                      prior."createdAt" < current_usage."createdAt"
                      OR (
                        prior."createdAt" = current_usage."createdAt"
                        AND prior.id < current_usage.id
                      )
                    )
                ), 0)
              )
            END AS "balanceBefore",
            CASE
              WHEN membership."amountPaid" IS NULL THEN NULL
              ELSE GREATEST(
                0,
                membership."amountPaid" - COALESCE((
                  SELECT SUM(prior."balanceDraw")
                  FROM membership_usages prior
                  WHERE prior."membershipId" = current_usage."membershipId"
                    AND (
                      prior."createdAt" < current_usage."createdAt"
                      OR (
                        prior."createdAt" = current_usage."createdAt"
                        AND prior.id <= current_usage.id
                      )
                    )
                ), 0)
              )
            END AS "balanceAfter"
          FROM membership_usages current_usage
          JOIN customer_memberships membership
            ON membership.id = current_usage."membershipId"
           AND membership."tenantId" = current_usage."tenantId"
          WHERE current_usage."tenantId" = o."tenantId"
            AND current_usage."orderId" = o.id
          ORDER BY current_usage."createdAt" DESC
          LIMIT 1
        ) usage ON TRUE
        LEFT JOIN membership_plans plan
          ON plan.id = COALESCE(usage."planId", o."membershipPlanId")
         AND plan."tenantId" = o."tenantId"
        LEFT JOIN customer_memberships membership
          ON membership.id = COALESCE(usage."membershipId", o."membershipId")
         AND membership."tenantId" = o."tenantId"
        WHERE o.id = $1 AND o."tenantId" = $2
        LIMIT 1
      `,
      [invoice.orderId, invoice.tenantId],
    );

    const order = orderRows[0] || {};
    const { rows: customerRows } = invoice.customerId
      ? await db.query(
          `
            SELECT
              c.points,
              c."walletBalance",
              c."outstandingAmount",
              (
                SELECT COUNT(*)::int
                FROM invoices visit
                WHERE visit."tenantId" = c."tenantId"
                  AND visit."customerId" = c.id
                  AND visit.status = 'issued'
                  AND visit."docType" <> 'credit_note'
              ) AS "lifetimeVisits",
              (
                SELECT MAX(visit."issuedAt")
                FROM invoices visit
                WHERE visit."tenantId" = c."tenantId"
                  AND visit."customerId" = c.id
                  AND visit.status = 'issued'
                  AND visit."docType" <> 'credit_note'
              ) AS "lastVisitAt"
            FROM customers c
            WHERE c.id = $1 AND c."tenantId" = $2
            LIMIT 1
          `,
          [invoice.customerId, invoice.tenantId],
        )
      : { rows: [] };

    const { rows: walletRows } =
      invoice.customerId && invoice.orderId
        ? await db.query(
            `
              SELECT
                COALESCE(
                  SUM(
                    CASE
                      WHEN type = 'debit' THEN amount
                      WHEN type = 'credit' THEN -amount
                      ELSE 0
                    END
                  ),
                  0
                ) AS "walletDeducted",
                (
                  ARRAY_AGG(
                    "balanceAfter"
                    ORDER BY "createdAt" ASC, id ASC
                  )
                )[1] AS "firstBalanceAfter",
                (
                  ARRAY_AGG(type ORDER BY "createdAt" ASC, id ASC)
                )[1] AS "firstType",
                (
                  ARRAY_AGG(amount ORDER BY "createdAt" ASC, id ASC)
                )[1] AS "firstAmount",
                (
                  ARRAY_AGG(
                    "balanceAfter"
                    ORDER BY "createdAt" DESC, id DESC
                  )
                )[1] AS "walletBalanceRemaining"
              FROM wallet_transactions
              WHERE "tenantId" = $1
                AND "customerId" = $2
                AND "orderId" = $3
            `,
            [invoice.tenantId, invoice.customerId, invoice.orderId],
          )
        : { rows: [] };

    const walletLedger = walletRows[0] || {};
    const customerSummary = customerRows[0] || {};
    const walletApplied = Math.max(
      0,
      Number(order.walletApplied || 0) -
        Number(order.membershipWalletPaid || 0),
    );
    const walletDeducted =
      walletRows.length && Number(walletLedger.walletDeducted) > 0
        ? Number(walletLedger.walletDeducted)
        : walletApplied;
    const firstWalletChange =
      walletLedger.firstType === "debit"
        ? Number(walletLedger.firstAmount || 0)
        : -Number(walletLedger.firstAmount || 0);

    return json({
      invoice: {
        id: invoice.id,
        number: invoice.number,
        status: invoice.status,
        customer: invoice.customer,
        /*
         * Normalized: an invoice snapshots the order's items verbatim, so
         * one raised from a pre-canonical booking line would otherwise
         * print "undefined × Haircut & Styling - ₹0" here. Read-side
         * normalization keeps every already-issued invoice correct
         * without touching a row. See lib/orders/order-items.js.
         */
        items: normalizeOrderItems(invoice.items),
        subtotal: invoice.subtotal,
        deliveryFee: invoice.deliveryFee,
        discount: invoice.discount,
        membershipDiscount: invoice.membershipDiscount,
        membershipApplied: invoice.membershipApplied,
        manualDiscount: invoice.manualDiscount,
        taxRate: invoice.taxRate,
        taxAmount: invoice.taxAmount,
        total: invoice.total,
        mode: invoice.mode,
        issuedAt: invoice.issuedAt,
        cancelledAt: invoice.cancelledAt,
        docType: invoice.docType,
        seller: sellerWithDesign(invoice.seller, tenantRows[0]?.taxSettings, tenantRows[0]?.paymentSettings),
        dueDate: invoice.dueDate || null,
        payment: await loadInvoicePaymentSafe(db, invoice.tenantId, invoice),
        buyer: invoice.buyer,
        placeOfSupply: invoice.placeOfSupply,
        taxBreakup: invoice.taxBreakup,
        taxableValue: invoice.taxableValue,
        cgst: invoice.cgst,
        sgst: invoice.sgst,
        igst: invoice.igst,
        roundOff: invoice.roundOff,
        reason: invoice.reason,
        refInvoiceNumber: invoice.refInvoiceNumber || null,
      },
      tenant: tenantRows[0] ? { ...tenantRows[0], taxSettings: undefined } : null,
      settlement: {
        wallet: {
          previousBalance:
            walletLedger.firstBalanceAfter === null ||
            walletLedger.firstBalanceAfter === undefined
              ? null
              : Number(walletLedger.firstBalanceAfter) + firstWalletChange,
          deducted: walletDeducted,
          balanceRemaining:
            walletLedger.walletBalanceRemaining === null ||
            walletLedger.walletBalanceRemaining === undefined
              ? customerSummary.walletBalance === null ||
                customerSummary.walletBalance === undefined
                ? null
                : Number(customerSummary.walletBalance)
              : Number(walletLedger.walletBalanceRemaining),
        },
        membership: {
          planName: order.membershipPlanName || null,
          deducted: Number(
            order.membershipBalanceDraw || order.membershipWalletPaid || 0,
          ),
          balanceBefore:
            order.membershipBalanceBefore === null ||
            order.membershipBalanceBefore === undefined
              ? null
              : Number(order.membershipBalanceBefore),
          discount: Number(
            order.membershipDiscountUsed || order.membershipDiscount || 0,
          ),
          balanceRemaining:
            order.membershipBalanceAfter === null ||
            order.membershipBalanceAfter === undefined
              ? order.membershipBalanceRemaining === null ||
                order.membershipBalanceRemaining === undefined
                ? null
                : Number(order.membershipBalanceRemaining)
              : Number(order.membershipBalanceAfter),
        },
        loyalty: {
          pointsEarned: Number(order.pointsEarned || 0),
          pointsRedeemed: Number(order.pointsRedeemed || 0),
          pointsValue: Number(order.pointsRedeemed || 0) > 0 ? Number(order.pointsDiscount || 0) : 0,
          pointsBalance:
            customerSummary.points === null ||
            customerSummary.points === undefined
              ? null
              : Number(customerSummary.points),
          lifetimeVisits: Number(customerSummary.lifetimeVisits || 0),
          lastVisitAt: customerSummary.lastVisitAt || null,
        },
        paymentSource: order.paymentSource || null,
        paymentType: order.paymentType || null,
        paymentAmount: Number(order.paymentAmount || 0),
        paymentStatus: order.paymentStatus || null,
        /*
         * A bill left on the customer's account: "Outstanding" or "Part paid"
         * instead of "paid", what is on account, the earlier outstanding this
         * payment cleared, and what the customer owes now.
         */
        paymentStatusLabel: (() => {
          const state = getOrderPaymentState({
            ...order,
            status: order.orderStatus,
            total: invoice.total,
          });
          return state.tone ? state.label : null;
        })(),
        outstanding: {
          onAccount: outstandingRowsTotal(order.payments),
          duesCollected: Number(order.duesCollected || 0),
          customerBalance: Number(customerSummary.outstandingAmount || 0),
        },
      },
    });
  } catch (e) {
    console.error("Public invoice error:", e);
    return err("Failed to load invoice", 500);
  }
}
