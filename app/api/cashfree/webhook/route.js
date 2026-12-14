import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import {
  resolveStatusOnPayment,
  resolveStatusOnPaymentSetting,
} from "@/lib/pos/pos-settings";
import {
  kindForMode,
  resolveOrderStatusSettings,
} from "@/lib/orders/order-status-config";

/*
 * Cashfree webhook receiver.
 *
 * Configure this URL in the Cashfree merchant dashboard:
 *   Webhooks -> Configure Webhooks -> https://<your-domain>/api/cashfree/webhook
 *
 * Feature access on Indocia still follows the existing approval model: a
 * verified payment is recorded as a pending request and an admin activates it.
 * This endpoint acknowledges genuine Cashfree events and logs them.
 */

const WEBHOOK_SECRET = process.env.CASHFREE_WEBHOOK_SECRET || "";

function isValidSignature(rawBody, signature) {
  if (!WEBHOOK_SECRET) return true; // Optional until configured
  if (!signature) return false;

  const expected = createHmac("sha256", WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request) {
  try {
    const rawBody = await request.text();
    const signature =
      request.headers.get("x-cashfree-signature") ||
      request.headers.get("x-webhook-signature") ||
      "";

    if (!isValidSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const type = event.type || event.event_type || "UNKNOWN";
    const orderId =
      event.data?.order_id || event.order_id || event.data?.order?.order_id;

    if (type === "PAYMENT_SUCCESS_WEBHOOK") {
      const amount = Number(
        event.data?.order_amount ??
          event.data?.order?.order_amount ??
          event.order_amount ??
          0,
      );

      /*
       * Feature purchases keep their approval flow. Storefront orders carry
       * the Cashfree order id in `paymentReference`, so a successful webhook
       * settles the same order the customer sees as "Pending payment" even
       * when the browser was closed before verification.
       */
      if (orderId) {
        await ensureSchema();

        const db = getDb();

        const { rows: orderRows } = await db.query(
          `
            SELECT id, "tenantId", status, mode
            FROM orders
            WHERE "paymentReference" = $1
            LIMIT 1
          `,
          [orderId],
        );

        const order = orderRows[0];

        /*
         * The webhook is the authoritative settlement when the browser is
         * closed. Apply the same status move the customer-facing completion
         * endpoint uses, so both paths end in the same order status.
         */
        let statusAfterPayment = null;

        if (order) {
          const { rows: tenantRows } = await db.query(
            `SELECT "posSettings", "orderStatusSettings", template FROM tenants WHERE id = $1`,
            [order.tenantId],
          );

          const tenant = tenantRows[0] || {};
          const statusConfig = resolveOrderStatusSettings(tenant);

          statusAfterPayment = resolveStatusOnPayment({
            statusOnPayment: resolveStatusOnPaymentSetting(tenant, statusConfig),
            mode: order.mode,
            currentStatus: order.status,
            statusConfig,
            kind: kindForMode(order.mode),
          }).status;
        }

        await db.query(
          `
            UPDATE orders
            SET "paymentStatus" = 'paid',
                "paymentAmount" = CASE WHEN $2 > 0 THEN $2 ELSE "paymentAmount" END,
                "paymentType" = 'online',
                "paymentSource" = 'external',
                status = COALESCE($3, status)
            WHERE "paymentReference" = $1
              AND coalesce("paymentStatus", '') != 'paid'
          `,
          [orderId, amount > 0 ? amount : null, statusAfterPayment],
        );
      }

      console.info("[cashfree-webhook] payment success", { orderId });
    } else {
      console.info("[cashfree-webhook] event", { type, orderId });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Cashfree webhook error:", error);
    return NextResponse.json(
      { error: error.message || "Webhook processing failed" },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: "ok",
    configured: Boolean(WEBHOOK_SECRET),
  });
}
