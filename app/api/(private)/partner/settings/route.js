import { json, err } from "@/api/_lib/helpers";
import { requirePartner } from "@/api/_lib/partner-auth";
import { updatePartnerPayoutDetails } from "@/lib/partners";

/**
 * PUT /api/partner/settings - update the caller's payout details.
 *
 * A partner/manager/agent maintains their own payment destination; the
 * platform never edits it on their behalf without an audit entry.
 */
export async function PUT(request) {
  const auth = await requirePartner(request);

  if (auth.error) return auth.error;

  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }

  const result = await updatePartnerPayoutDetails(auth.account.id, {
    payoutMethod: body?.payoutMethod,
    payoutDetails: body?.payoutDetails,
  });

  if (!result.ok) {
    return err(result.error || "Could not save payout details.", 400);
  }

  return json({ success: true, account: result.account });
}
