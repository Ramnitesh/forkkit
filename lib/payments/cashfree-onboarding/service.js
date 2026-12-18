import {
  createMerchant,
  createOnboardingLink,
  getMerchant,
} from "./partner-client.js";
import { deriveOnboardingState, describeOnboarding, merchantIdFor } from "./state.js";
import { getOnboarding, saveOnboarding } from "./store.js";

/**
 * Create the Cashfree sub-merchant for this business (once) and return a
 * one-hour link to the hosted sign-up form.
 */
export async function startOnboarding(db, { tenantId, business, returnUrl }) {
  const merchantId = merchantIdFor(tenantId);
  const existing = await getOnboarding(db, tenantId);

  /* The account is created once; later clicks only need a fresh link. */
  if (!existing) {
    const created = await createMerchant({
      merchant_id: merchantId,
      merchant_email: business.email,
      merchant_name: business.name,
      poc_phone: business.phone,
      merchant_site_url: business.siteUrl,
    });

    await saveOnboarding(db, tenantId, merchantId, deriveOnboardingState(created));
  }

  const link = await createOnboardingLink(merchantId, returnUrl);

  return { link, state: existing?.state || "pending" };
}

/** Ask Cashfree where the business's sign-up stands and remember it. */
export async function refreshOnboarding(db, tenantId, merchantId) {
  const merchant = await getMerchant(merchantId);
  const state = deriveOnboardingState(merchant);

  await saveOnboarding(db, tenantId, merchantId, state);

  return { state, detail: describeOnboarding(merchant) };
}
