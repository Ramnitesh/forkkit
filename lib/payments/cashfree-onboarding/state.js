/*
 * Cashfree words a merchant's progress two ways (onboarding_status, and the
 * Payment Gateway product's KYC status). Collapse both into one of:
 * pending | submitted | active | rejected | suspended.
 */
export function deriveOnboardingState(merchant) {
  const status = String(merchant?.onboarding_status || "").toUpperCase();

  const pg = (merchant?.product_status || []).find((product) =>
    /^(PG|PAYMENT[ _]?GATEWAY)$/i.test(String(product?.product_name || "").trim()),
  );

  const kyc = String(pg?.product_min_kyc_status || "").toUpperCase();

  if (status === "SUSPENDED") return "suspended";
  if (status === "REJECTED" || kyc === "MIN_KYC_REJECTED") return "rejected";
  if (status === "ACTIVE" || kyc === "MIN_KYC_APPROVED") return "active";
  if (kyc === "MIN_KYC_SUBMITTED") return "submitted";

  return "pending";
}

/** Cashfree's own words for where a sign-up stands, shown beside our summary. */
export function describeOnboarding(merchant) {
  const parts = [];

  if (merchant?.onboarding_status) parts.push(`Account: ${merchant.onboarding_status}`);

  for (const product of merchant?.product_status || []) {
    parts.push(`${product.product_name}: ${product.product_min_kyc_status}`);
  }

  return parts.join(" · ");
}

/** Cashfree merchant ids: letters, digits, - and _, at most 40 characters. */
export function merchantIdFor(tenantId) {
  return `indocia_${String(tenantId).replace(/[^a-zA-Z0-9_-]/g, "")}`.slice(0, 40);
}
