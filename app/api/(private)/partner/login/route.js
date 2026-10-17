import { json, err } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { signPartnerToken } from "@/api/_lib/partner-auth";
import { getPartnerAccountByPhone, normalizePhone } from "@/lib/partners";

/**
 * POST /api/partner/login — phone-OTP login for the partner portal.
 *
 * Same verification as the merchant dashboard, different destination:
 * a valid partner account gets a partner-scoped token and lands on
 * /partner. An application still awaiting approval is told so rather
 * than being handed a token that every partner route would reject.
 */
export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }

  const { phone, accessToken } = body || {};

  const cleanPhone = normalizePhone(phone);

  if (cleanPhone.length !== 10 || !accessToken) {
    return err("Verified phone number is required", 400);
  }

  try {
    await verifyPhoneAccessToken(accessToken, cleanPhone);
  } catch (verificationError) {
    return err(verificationError.message || "Phone verification failed", 401);
  }

  const account = await getPartnerAccountByPhone(cleanPhone);

  if (!account) {
    return err("No partner account exists for this number", 401);
  }

  if (account.status === "pending_approval") {
    return json(
      {
        error: "Your partner application is awaiting approval.",
        code: "partner_pending",
      },
      403,
    );
  }

  if (account.status === "suspended") {
    return json(
      {
        error: account.suspendedReason
          ? `Your partner account is suspended: ${account.suspendedReason}`
          : "Your partner account is suspended.",
        code: "partner_suspended",
      },
      403,
    );
  }

  if (account.status !== "active") {
    return err("This partner account is not active", 403);
  }

  const token = signPartnerToken(account);

  return json({
    token,
    account: {
      id: account.id,
      name: account.name,
      phone: account.phone,
      accountType: account.accountType,
      referralCode: account.referralCode,
      status: account.status,
    },
    redirect: "/partner",
  });
}
