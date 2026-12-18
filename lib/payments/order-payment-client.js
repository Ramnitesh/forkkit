/*
 * Client-side helper for Cashfree's hosted checkout on storefront orders.
 *
 * Used both by the cart (immediately after Order Now) and by the Pay Now
 * button on an unpaid order, so there is one implementation of the SDK dance
 * and one place that turns a failed/cancelled checkout into a clear message.
 */

import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";

const SDK_URL = "https://sdk.cashfree.com/js/v3/cashfree.js";
let scriptPromise = null;

/*
 * Load Cashfree's script once, then build a checkout for the given mode.
 * The mode is the business's own environment, sent by the server with each
 * payment, so one app can serve sandbox and production businesses.
 */
export function loadCashfreeSdk(environment) {
  const mode = environment === "production" ? "production" : "sandbox";

  if (typeof window === "undefined") {
    return Promise.reject(new Error("Payment can only be opened in a browser."));
  }

  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      if (typeof window.Cashfree === "function") return resolve();

      const existing = document.querySelector(`script[src="${SDK_URL}"]`);
      const script = existing || document.createElement("script");

      script.onload = () => resolve();

      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("Cashfree checkout could not be loaded."));
      };

      if (!existing) {
        script.src = SDK_URL;
        script.async = true;
        document.head.appendChild(script);
      }
    });
  }

  return scriptPromise.then(() => {
    if (typeof window.Cashfree !== "function") {
      scriptPromise = null;
      throw new Error("Cashfree checkout could not be loaded.");
    }

    return window.Cashfree({ mode });
  });
}

async function callPaymentApi(slug, payload) {
  const stored = getStoredCustomer(slug);

  if (!stored?.token) {
    throw new Error("Please sign in again to pay for this order.");
  }

  const res = await fetch("/api/order-payment", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...customerAuthHeaders(slug, stored.token),
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || "The payment could not be started.");
  }

  return data;
}

/**
 * Open hosted checkout for an order and settle it when Cashfree confirms.
 *
 * Resolves with `{ paid: true }` on success. A cancelled or failed checkout
 * resolves with `{ paid: false }` rather than throwing - the order stays in
 * "Pending payment" and the customer can use Pay Now again.
 */
export async function payForOrder({ slug, orderId, returnUrl }) {
  if (!slug || !orderId) {
    throw new Error("The order could not be identified for payment.");
  }

  const started = await callPaymentApi(slug, {
    action: "start",
    orderId,
    ...(returnUrl ? { returnUrl } : {}),
  });

  if (started.alreadyPaid || started.nothingToPay) {
    return { paid: true, amount: started.amount || 0, alreadyPaid: true };
  }

  if (!started.paymentSessionId) {
    throw new Error("Cashfree did not return a payment session.");
  }

  const cashfree = await loadCashfreeSdk(started.environment);

  const result = await cashfree.checkout({
    paymentSessionId: started.paymentSessionId,
    redirectTarget: "_modal",
  });

  if (result?.error) {
    return {
      paid: false,
      cancelled: true,
      error: result.error?.message || "The payment was cancelled.",
    };
  }

  const verified = await callPaymentApi(slug, {
    action: "complete",
    orderId,
  });

  if (!verified.paid) {
    return {
      paid: false,
      status: verified.status || "PENDING",
      error: `Payment is ${verified.status || "not confirmed"}. Your order is pending payment.`,
    };
  }

  return {
    paid: true,
    amount: verified.amount ?? started.amount,
    paymentRef: verified.paymentRef,
  };
}
