import { json } from "@/api/_lib/helpers";
import { requirePartner } from "@/api/_lib/partner-auth";
import { listReferralsForAccount } from "@/lib/partners";

/** GET /api/partner/referrals — the merchants attributed to the caller's circle. */
export async function GET(request) {
  const auth = await requirePartner(request);

  if (auth.error) return auth.error;

  const referrals = await listReferralsForAccount(auth.account);

  return json({ referrals });
}
