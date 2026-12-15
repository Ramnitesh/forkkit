import { NextResponse } from "next/server";
import { requireAuth } from "@/api/_lib/auth";
import { cashfreeCustomerId } from "@/lib/growth/feature-online-payment";

/*
 * Cashfree order API for the business features checkout.
 *
 * The secret key never leaves the server. The browser only receives the
 * order_id and payment_session_id needed to open the hosted checkout.
 */

const CLIENT_ID = process.env.CASHFREE_CLIENT_ID || "";
const CLIENT_SECRET = process.env.CASHFREE_CLIENT_SECRET || "";
const ENVIRONMENT = process.env.CASHFREE_ENVIRONMENT || "sandbox";
const API_VERSION = "2025-01-01";
/* The same people who manage feature billing (business/features). */
const BILLING_ROLES = ["owner", "super_admin"];

function baseUrl() {
  return ENVIRONMENT === "production"
    ? "https://api.cashfree.com"
    : "https://sandbox.cashfree.com";
}

function headers() {
  return {
    "X-Client-Id": CLIENT_ID,
    "X-Client-Secret": CLIENT_SECRET,
    "x-api-version": API_VERSION,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function configError() {
  if (!CLIENT_ID || !CLIENT_SECRET || CLIENT_ID.startsWith("your-")) {
    return "Cashfree is not configured. Set CASHFREE_CLIENT_ID and CASHFREE_CLIENT_SECRET in .env.";
  }

  /*
   * A prod key sent to the sandbox host (or vice versa) is rejected with a
   * bare 401 "authentication Failed", which reads like a code bug. Catch the
   * mismatch here so the checkout shows what actually needs fixing.
   */
  const usingProdKey = CLIENT_SECRET.includes("_prod_");
  const usingTestKey = CLIENT_SECRET.includes("_test_");

  if (ENVIRONMENT !== "production" && usingProdKey) {
    return "Cashfree credentials mismatch: CASHFREE_ENVIRONMENT is 'sandbox' but CASHFREE_CLIENT_SECRET is a production key. Use your sandbox API keys (or set CASHFREE_ENVIRONMENT=production).";
  }

  if (ENVIRONMENT === "production" && usingTestKey) {
    return "Cashfree credentials mismatch: CASHFREE_ENVIRONMENT is 'production' but CASHFREE_CLIENT_SECRET is a test key. Use your production API keys (or set CASHFREE_ENVIRONMENT=sandbox).";
  }

  return null;
}

/* Create an order for the selected feature bundle. */
export async function POST(request) {
  const { user, error: refused } = await requireAuth(request, BILLING_ROLES);
  if (refused) return refused;

  const missing = configError();
  if (missing) {
    return NextResponse.json({ error: missing }, { status: 503 });
  }

  try {
    const body = await request.json();
    const amount = Number(body.orderAmount ?? body.order_amount);
    const customer = body.customer || {};
    const returnUrl = body.returnUrl || null;

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "A valid order amount is required." },
        { status: 400 }
      );
    }

    /*
     * `order_tags` is intentionally omitted. Cashfree validates
     * checkout_context strictly (<=100 chars, no commas/URLs/HTML), and the
     * selected features are already recorded on our own payment request.
     */
    const payload = {
      order_amount: amount,
      order_currency: body.orderCurrency || "INR",
      customer_details: {
        /* Set here, not by the browser: the features purchase checks it. */
        customer_id: cashfreeCustomerId(user.tenantId),
        customer_name: String(customer.name || "Indocia Customer"),
        customer_email: String(customer.email || "customer@example.com"),
        customer_phone: String(customer.phone || "9999999999"),
      },
      ...(returnUrl ? { order_meta: { return_url: returnUrl } } : {}),
    };

    const response = await fetch(`${baseUrl()}/pg/orders`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: data.message || "Could not create Cashfree order." },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      orderId: data.order_id ?? data.data?.order_id,
      paymentSessionId:
        data.payment_session_id ?? data.data?.payment_session_id,
    });
  } catch (error) {
    console.error("Cashfree create order failed:", error);
    return NextResponse.json(
      { error: error.message || "Could not create Cashfree order." },
      { status: 500 }
    );
  }
}

/* Verify a completed order. Cashfree marks success with order_status PAID. */
export async function GET(request) {
  const { error: refused } = await requireAuth(request, BILLING_ROLES);
  if (refused) return refused;

  const missing = configError();
  if (missing) {
    return NextResponse.json({ error: missing }, { status: 503 });
  }

  const orderId = new URL(request.url).searchParams.get("orderId");

  if (!orderId) {
    return NextResponse.json(
      { error: "orderId is required." },
      { status: 400 }
    );
  }

  try {
    const response = await fetch(
      `${baseUrl()}/pg/orders/${encodeURIComponent(orderId)}`,
      { method: "GET", headers: headers() }
    );

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: data.message || "Could not verify Cashfree order." },
        { status: response.status }
      );
    }

    const order = data.data || data;
    const orderStatus = order.order_status;

    return NextResponse.json({
      success: true,
      orderId,
      orderStatus,
      paid: orderStatus === "PAID",
      amount: order.order_amount,
      paymentRef: order.cf_payment_id || orderId,
    });
  } catch (error) {
    console.error("Cashfree verify order failed:", error);
    return NextResponse.json(
      { error: error.message || "Could not verify Cashfree order." },
      { status: 500 }
    );
  }
}
