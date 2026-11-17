import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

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
      // Payment is confirmed by Cashfree. The tenant's request is already
      // on file with the order id as its payment reference, so no DB write
      // is needed here - admin activation follows the normal flow.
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
