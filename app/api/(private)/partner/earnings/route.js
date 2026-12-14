import { json } from "@/api/_lib/helpers";
import { requirePartner } from "@/api/_lib/partner-auth";
import {
  getCommissionTotals,
  listCommissionsForAccount,
  qualifyPendingCommissions,
} from "@/lib/partner/partner-commission";
import { getPartnerSettings } from "@/lib/partner/partners";

/**
 * GET /api/partner/earnings - commission history + running totals.
 *
 * Runs the qualification sweep first so a commission whose hold window
 * has elapsed shows as available without waiting for a scheduler.
 */
export async function GET(request) {
  const auth = await requirePartner(request);

  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);

  const status = searchParams.get("status") || null;

  await qualifyPendingCommissions({ accountId: auth.account.id });

  const [totals, commissions, settings] = await Promise.all([
    getCommissionTotals(auth.account.id),
    listCommissionsForAccount(auth.account, { status }),
    getPartnerSettings(),
  ]);

  return json({ totals, commissions, settings });
}
