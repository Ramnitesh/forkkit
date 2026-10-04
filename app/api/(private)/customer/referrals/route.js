import { getDb, ensureSchema } from "@/lib/mongodb";
import { getCustomerReferralSummary } from "@/lib/referrals";
import { getTenantOrigin } from "@/lib/navigation";

import { json, err } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";

/**
 * GET /api/customer/referrals
 *
 * The signed-in customer's own referral code, the people they referred and
 * how much wallet credit those referrals actually paid them.
 *
 * The tenantId and tenantSlug both come from the verified customer JWT,
 * never from a query parameter, so one customer can never read another's
 * referrals or forge a share link for a different store.
 */
export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const summary = await getCustomerReferralSummary(
      customer.tenantId,
      customer.customerId,
    );

    /*
     * Built from the signed slug so the link always points at the store the
     * customer actually belongs to, and as a full canonical origin rather than
     * a `/t/<slug>` path: the canonical storefront is a subdomain
     * (royalbakery.indocia.in), where a hostless `/t/royalbakery` path does
     * not resolve. A shared link has to survive leaving the app entirely.
     */
    let shareUrl = null;

    if (summary.code && customer.tenantSlug) {
      shareUrl = getTenantOrigin(customer.tenantSlug, `/?ref=${summary.code}`);
    }

    return json({ ...summary, shareUrl });
  } catch (e) {
    console.error("Customer referrals error:", e);
    return err("Failed to load your referrals", 500);
  }
}
