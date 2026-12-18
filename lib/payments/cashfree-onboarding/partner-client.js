/*
 * Cashfree Partner (merchant onboarding) API. Server-only; the partner key
 * never reaches a browser. This is separate from lib/payments/cashfree.js,
 * which takes payments with a business's own keys.
 */

const PARTNER_KEY = process.env.CASHFREE_PARTNER_API_KEY || "";
const ENVIRONMENT = process.env.CASHFREE_PARTNER_ENVIRONMENT || "sandbox";

export function partnerConfigured() {
  return Boolean(PARTNER_KEY);
}

function baseUrl() {
  return ENVIRONMENT === "production"
    ? "https://api.cashfree.com/partners"
    : "https://api-sandbox.cashfree.com/partners";
}

async function call(path, options = {}) {
  const response = await fetch(`${baseUrl()}${path}`, {
    ...options,
    headers: {
      "x-partner-apikey": PARTNER_KEY,
      "x-api-version": "2023-01-01",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
  });

  const data = await response.json().catch(() => ({}));

  /* Cashfree's own wording is the only clue when sign-up misbehaves. */
  if (!response.ok || process.env.CASHFREE_ONBOARDING_DEBUG === "1") {
    console.error("[cashfree-onboarding]", options.method || "GET", path, response.status, JSON.stringify(data));
  }

  return { ok: response.ok, status: response.status, data };
}

function failure(result, fallback) {
  const error = new Error(result.data?.message || fallback);
  error.status = result.status;
  error.code = result.data?.code;

  return error;
}

/** Create the sub-merchant. An existing one with this id is fine. */
export async function createMerchant(merchant) {
  const result = await call("/merchants", {
    method: "POST",
    body: JSON.stringify(merchant),
  });

  if (result.ok) return result.data;

  if (result.status === 409) return { merchant_id: merchant.merchant_id };

  throw failure(result, "Could not start Cashfree sign-up.");
}

export async function getMerchant(merchantId) {
  const result = await call(`/merchants/${encodeURIComponent(merchantId)}`);

  if (!result.ok) throw failure(result, "Could not read the Cashfree sign-up status.");

  return result.data;
}

/*
 * A link to the hosted KYC form, valid for one hour. Cashfree's reference
 * page spells the path with an underscore and its guide with a hyphen, so
 * try the reference form first and the other if the path itself is unknown.
 */
export async function createOnboardingLink(merchantId, returnUrl) {
  const body = JSON.stringify({ type: "account_onboarding", return_url: returnUrl });
  const id = encodeURIComponent(merchantId);

  let result = await call(`/merchants/${id}/onboarding_link`, { method: "POST", body });

  if (!result.ok && [404, 405].includes(result.status) && result.data?.code !== "partner_connect_not_found") {
    result = await call(`/merchants/${id}/onboarding-link`, { method: "POST", body });
  }

  if (!result.ok) throw failure(result, "Could not create the Cashfree sign-up link.");

  const link = result.data?.onboarding_link;

  if (!link) throw new Error("Cashfree did not return a sign-up link.");

  return link;
}

/** For verifying Cashfree's webhook signature, which is made with this key. */
export function partnerApiKey() {
  return PARTNER_KEY;
}
