import { json, err } from "@/api/_lib/helpers";
import { getPartnerAccountByCode, getPartnerSettings } from "@/lib/partner/partners";

/**
 * GET /api/partner/referral?code=XXXX
 *
 * Public validation for a referral link/code, used by the signup page
 * to show "referred by <name>" before the merchant commits. Only a
 * display name and account type are exposed - never the phone or any
 * other account detail.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);

  const code = String(searchParams.get("code") || "").trim();

  if (!code) {
    return err("A referral code is required", 400);
  }

  const account = await getPartnerAccountByCode(code);

  if (!account || account.status !== "active") {
    return json({ valid: false, code: code.toUpperCase() });
  }

  const firstName = String(account.name || "")
    .trim()
    .split(/\s+/)[0];

  /* The signup page sizes its referral cookie from this, so a longer
   * attribution window is not silently clipped by the cookie lifetime. */
  const settings = await getPartnerSettings();

  return json({
    valid: true,
    code: account.referralCode,
    referrerName: firstName || null,
    accountType: account.accountType,
    attributionWindowDays: Number(settings.attributionWindowDays) || 0,
  });
}
