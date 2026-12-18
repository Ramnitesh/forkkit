import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { fetchCashfreeOrder } from "@/lib/payments/cashfree";
import { loadTenantCashfree } from "@/lib/payments/tenant-cashfree";
import {
  resolveStatusOnPayment,
  resolveStatusOnPaymentSetting,
} from "@/lib/pos/pos-settings";
import {
  kindForMode,
  resolveOrderStatusSettings,
} from "@/lib/orders/order-status-config";

/*
 * Payment callback for ONE business's own Cashfree account. Cashfree signs
 * each call with that business's secret: base64(HMAC-SHA256(timestamp + body)),
 * sent in x-webhook-signature / x-webhook-timestamp. The signature must match
 * before anything is read, and the payment is then confirmed with Cashfree
 * itself, so the body is never trusted for the amount.
 */

function signatureMatches(secret, timestamp, rawBody, signature) {
  if (!timestamp || !signature) return false;

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}${rawBody}`)
    .digest("base64");

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);

  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request, { params }) {
  const { tenantId } = await params;
  const rawBody = await request.text();

  try {
    await ensureSchema();

    const db = getDb();
    const credentials = await loadTenantCashfree(db, tenantId);

    if (!credentials) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const signature =
      request.headers.get("x-webhook-signature") ||
      request.headers.get("x-cashfree-signature") ||
      "";

    const timestamp =
      request.headers.get("x-webhook-timestamp") ||
      request.headers.get("x-cashfree-timestamp") ||
      "";

    if (
      !signatureMatches(credentials.clientSecret, timestamp, rawBody, signature)
    ) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    let event;

    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const orderId = event.data?.order?.order_id || event.data?.order_id;

    if (event.type !== "PAYMENT_SUCCESS_WEBHOOK" || !orderId) {
      return NextResponse.json({ received: true });
    }

    const { rows } = await db.query(
      `
        SELECT id, status, mode, "paymentStatus"
        FROM orders
        WHERE "tenantId" = $1 AND "paymentReference" = $2
        LIMIT 1
      `,
      [tenantId, orderId],
    );

    const order = rows[0];

    if (!order || String(order.paymentStatus || "").toLowerCase() === "paid") {
      return NextResponse.json({ received: true });
    }

    /* Confirm with Cashfree; the webhook body only tells us where to look. */
    const verified = await fetchCashfreeOrder(orderId, credentials);

    if (!verified.paid) return NextResponse.json({ received: true });

    const { rows: tenantRows } = await db.query(
      `SELECT "posSettings", "orderStatusSettings", template FROM tenants WHERE id = $1`,
      [tenantId],
    );

    const tenant = tenantRows[0] || {};
    const statusConfig = resolveOrderStatusSettings(tenant);

    const statusAfterPayment = resolveStatusOnPayment({
      statusOnPayment: resolveStatusOnPaymentSetting(tenant, statusConfig),
      mode: order.mode,
      currentStatus: order.status,
      statusConfig,
      kind: kindForMode(order.mode),
    }).status;

    await db.query(
      `
        UPDATE orders
        SET "paymentStatus" = 'paid',
            "paymentAmount" = $3,
            "paymentType" = 'online',
            "paymentSource" = 'external',
            status = COALESCE($4, status)
        WHERE id = $1
          AND "tenantId" = $2
          AND coalesce("paymentStatus", '') != 'paid'
      `,
      [
        order.id,
        tenantId,
        Number(verified.amount) || 0,
        statusAfterPayment,
      ],
    );

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Tenant Cashfree webhook error:", error);

    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
