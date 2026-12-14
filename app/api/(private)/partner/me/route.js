import { json } from "@/api/_lib/helpers";
import { requirePartner } from "@/api/_lib/partner-auth";
import { getLinkedTenant, getPublicPartnerRates } from "@/lib/partner/partners";

/** GET /api/partner/me - the signed-in partner account. */
export async function GET(request) {
  const auth = await requirePartner(request);

  if (auth.error) return auth.error;

  const { account } = auth;

  return json({
    account: {
      id: account.id,
      name: account.name,
      phone: account.phone,
      email: account.email,
      accountType: account.accountType,
      referralCode: account.referralCode,
      status: account.status,
      teamOwnerId: account.teamOwnerId,
      linkedTenantId: account.linkedTenantId || null,
      payoutMethod: account.payoutMethod,
      payoutDetails: account.payoutDetails,
    },
    /* The store this partner also owns, if any. The two logins are
     * separate rows; this is an explicit link, never a phone match. */
    linkedTenant: await getLinkedTenant(account),
    /* The admin's commission plan, so the portal (and the public register
     * pitch) can quote the real numbers instead of a hard-coded one. */
    rates: await getPublicPartnerRates(),
  });
}
