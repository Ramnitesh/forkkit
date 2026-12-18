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

function baseUrl(environment = ENVIRONMENT) {
  return environment === "production"
    ? "https://api.cashfree.com"
    : "https://sandbox.cashfree.com";
}

/*
 * `credentials` is a business's own { clientId, clientSecret, environment }
 * (see lib/payments/tenant-cashfree.js). Without it the platform keys from
 * .env are used, which only the Indocia feature checkout may do.
 */
function headers(credentials) {
  return {
    "X-Client-Id": credentials?.clientId || CLIENT_ID,
    "X-Client-Secret": credentials?.clientSecret || CLIENT_SECRET,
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
  credentials,
  notifyUrl,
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
    ...(returnUrl || notifyUrl
      ? {
          order_meta: {
            ...(returnUrl ? { return_url: returnUrl } : {}),
            ...(notifyUrl ? { notify_url: notifyUrl } : {}),
          },
        }
      : {}),
  };

  const response = await fetch(`${baseUrl(credentials?.environment)}/pg/orders`, {
    method: "POST",
    headers: headers(credentials),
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
export async function fetchCashfreeOrder(orderId, credentials) {
  const response = await fetch(
    `${baseUrl(credentials?.environment)}/pg/orders/${encodeURIComponent(orderId)}`,
    { method: "GET", headers: headers(credentials) },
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

/**
 * Check a business's keys without creating anything: look up an order that
 * cannot exist. Bad keys answer 401/403; good keys answer 404.
 */
export async function verifyCashfreeCredentials(credentials) {
  const response = await fetch(
    `${baseUrl(credentials.environment)}/pg/orders/indocia_key_check`,
    { method: "GET", headers: headers(credentials) },
  );

  if (response.status === 404 || response.status === 400) return { ok: true };

  const body = await response.json().catch(() => ({}));

  if (response.status === 401) {
    return {
      ok: false,
      error:
        "Cashfree rejected these keys. Check the App ID, the Secret Key and that the environment matches.",
    };
  }

  /* 403 means the keys are known but the account cannot use the API yet. */
  if (response.status === 403) {
    return {
      ok: false,
      error: body.message
        ? `Cashfree says: ${body.message}`
        : "Cashfree refused this account. Check that Payment Gateway is activated on it.",
    };
  }

  return { ok: false, error: "Cashfree could not be reached. Try again." };
}
