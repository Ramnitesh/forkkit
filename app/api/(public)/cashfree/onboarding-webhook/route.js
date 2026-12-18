import { NextResponse } from "next/server";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { partnerApiKey } from "@/lib/payments/cashfree-onboarding/partner-client";
import { refreshOnboarding } from "@/lib/payments/cashfree-onboarding/service";
import { findOnboardingByMerchant } from "@/lib/payments/cashfree-onboarding/store";
import { onboardingSignatureValid } from "@/lib/payments/cashfree-onboarding/webhook-signature";

/*
 * Cashfree tells us when a business's sign-up changes (MERCHANT_ONBOARDING_STATUS).
 * Set this URL in the Cashfree Partner Dashboard -> Developers -> Webhooks.
 * The body only says which merchant changed; the new status is read back from
 * Cashfree's API, so a forged or stale body cannot approve anyone.
 */
export async function POST(request) {
  const rawBody = await request.text();

  const valid = onboardingSignatureValid(
    partnerApiKey(),
    request.headers.get("x-webhook-timestamp") ||
      request.headers.get("x-cashfree-timestamp"),
    rawBody,
    request.headers.get("x-webhook-signature") ||
      request.headers.get("x-cashfree-signature"),
  );

  if (!valid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const merchantId = JSON.parse(rawBody)?.data?.merchant_id;

    if (merchantId) {
      await ensureSchema();

      const db = getDb();
      const row = await findOnboardingByMerchant(db, merchantId);

      if (row) await refreshOnboarding(db, row.tenantId, row.merchantId);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Cashfree onboarding webhook error:", error);

    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
