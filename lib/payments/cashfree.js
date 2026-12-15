/*
 * Server-only Cashfree helpers shared by the features checkout and the
 * storefront order payment flow. The secret key never leaves the server;
 * browsers only ever receive the payment session id.
 */

const CLIENT_ID = process.env.CASHFREE_CLIENT_ID || "";
const CLIENT_SECRET = process.env.CASHFREE_CLIENT_SECRET || "";
const ENVIRONMENT = process.env.CASHFREE_ENVIRONMENT || "sandbox";
const API_VERSION = "2025-01-01";

export function cashfreeConfigError() {
  if (!CLIENT_ID || !CLIENT_SECRET || CLIENT_ID.startsWith("your-")) {
    return "Cashfree is not configured. Set CASHFREE_CLIENT_ID and CASHFREE_CLIENT_SECRET in .env.";
  }

  const usingProdKey = CLIENT_SECRET.includes("_prod_");
  const usingTestKey = CLIENT_SECRET.includes("_test_");

  if (ENVIRONMENT !== "production" && usingProdKey) {
    return "Cashfree credentials mismatch: CASHFREE_ENVIRONMENT is 'sandbox' but CASHFREE_CLIENT_SECRET is a production key. Use your sandbox keys (or set CASHFREE_ENVIRONMENT=production).";
  }

  if (ENVIRONMENT === "production" && usingTestKey) {
    return "Cashfree credentials mismatch: CASHFREE_ENVIRONMENT is 'production' but CASHFREE_CLIENT_SECRET is a test key. Use your production keys (or set CASHFREE_ENVIRONMENT=sandbox).";
  }

  return null;
}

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

/** Create a Cashfree order and return the ids the browser needs. */
export async function createCashfreeOrder({
  amount,
  customer,
  returnUrl,
  currency = "INR",
}) {
  const value = Number(amount);

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("A valid order amount is required.");
  }

  const payload = {
    order_amount: value,
    order_currency: currency,
    customer_details: {
      customer_id: String(customer?.id || `customer_${Date.now()}`),
      customer_name: String(customer?.name || "Customer"),
      customer_email: String(customer?.email || "customer@example.com"),
      customer_phone: String(customer?.phone || "9999999999"),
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
    throw new Error(data.message || "Could not create Cashfree order.");
  }

  return {
    orderId: data.order_id ?? data.data?.order_id,
    paymentSessionId:
      data.payment_session_id ?? data.data?.payment_session_id,
  };
}

/** Fetch the authoritative status of a Cashfree order. */
export async function fetchCashfreeOrder(orderId) {
  const response = await fetch(
    `${baseUrl()}/pg/orders/${encodeURIComponent(orderId)}`,
    { method: "GET", headers: headers() },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Could not verify Cashfree order.");
  }

  const order = data.data || data;

  return {
    orderId,
    orderStatus: order.order_status,
    customerId: order.customer_details?.customer_id || null,
    paid: order.order_status === "PAID",
    amount: order.order_amount,
    paymentRef: order.cf_payment_id || orderId,
  };
}
