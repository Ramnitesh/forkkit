import { json } from "@/api/_lib/helpers";
import { getPublicPartnerRates } from "@/lib/partner/partners";

export const dynamic = "force-dynamic";

/**
 * GET /api/partner/rates - the commission plan as the portal advertises it.
 *
 * Public on purpose: the sign-in and "become a partner" screens have no
 * session yet, and the numbers are a headline, not sensitive data. The rates
 * themselves remain the admin's (partner_commission_settings).
 */
export async function GET() {
  return json({ rates: await getPublicPartnerRates() });
}
