import { getDb, ensureSchema } from "@/lib/mongodb";
import { getOrCreateReferralCode, getOrCreateProgram } from "@/lib/referrals";
import { getTenantOrigin } from "@/lib/navigation";

import { json, err } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";

/**
 * POST /api/customer/referrals/share
 *
 * Mints (once) and returns the customer's share code plus a ready-to-send
 * message. Kept separate from GET so the storefront can regenerate the
 * share text on demand without re-fetching the whole referral list.
 */
export async function POST(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const result = await getOrCreateReferralCode(customer.tenantId, customer.customerId);
    if (!result.ok) return err(result.error || "Could not generate your code", 400);

    const tenantName = customer.tenantName || "us";
    const code = result.code;

    /*
     * Both halves have to be in the message: the code for someone who just
     * types it in at signup, and the link for someone who taps it. The
     * storefront also offers a plain code field, so neither path is a
     * dead end.
     *
     * The two rewards land at different moments, and the copy has to say so
     * rather than bundling them into "wallet credit on your first order":
     * the friend's credit is in their wallet the moment they sign in, which is
     * what makes the offer worth acting on, and only this side waits for the
     * first order.
     */
    const url = customer.tenantSlug
      ? getTenantOrigin(customer.tenantSlug, `/?ref=${code}`)
      : null;

    const program = await getOrCreateProgram(customer.tenantId);
    const friendBonus = Number(program?.referredRewardAmount || 0);
    const referrerBonus = Number(program?.referrerRewardAmount || 0);

    const rupee = (amount) => `₹${amount.toLocaleString("en-IN")}`;

    const offer = [
      friendBonus > 0 ? `${rupee(friendBonus)} goes straight into your wallet` : null,
      referrerBonus > 0 ? `I get ${rupee(referrerBonus)} once you order` : null,
    ]
      .filter(Boolean)
      .join(", and ");

    const message =
      `Join ${tenantName} with my referral code ${code}` +
      (offer ? ` — ${offer}.` : ".") +
      (url ? ` ${url}` : "");

    return json({ code, message, url });
  } catch (e) {
    console.error("Customer referral share error:", e);
    return err("Could not prepare your referral code", 500);
  }
}
