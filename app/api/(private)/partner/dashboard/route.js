import { json } from "@/api/_lib/helpers";
import { requirePartner } from "@/api/_lib/partner-auth";
import { getPartnerDashboardData } from "@/lib/partner/partner-commission";

/** GET /api/partner/dashboard - the portal home cards. */
export async function GET(request) {
  const auth = await requirePartner(request);

  if (auth.error) return auth.error;

  const data = await getPartnerDashboardData(auth.account);

  return json(data);
}
