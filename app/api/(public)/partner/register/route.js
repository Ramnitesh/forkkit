import { json, err } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { registerPartner } from "@/lib/partners";

/**
 * POST /api/partner/register - apply to join the partner program.
 *
 * Phone-verified like every other account creation in this app: the
 * caller proves control of the number with a Supabase OTP access token,
 * so a partner code cannot be squatted by a phone the owner does not
 * hold. Whether the new account goes live immediately or waits for an
 * admin is the platform's `requirePartnerApproval` setting.
 */
export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }

  const { name, phone, email, accessToken, payoutMethod, payoutDetails } = body || {};

  const cleanPhone = String(phone || "").replace(/\D/g, "");

  if (cleanPhone.length !== 10 || !accessToken) {
    return err("A verified phone number is required", 400);
  }

  try {
    await verifyPhoneAccessToken(accessToken, cleanPhone);
  } catch (verificationError) {
    return err(verificationError.message || "Phone verification failed", 401);
  }

  const result = await registerPartner({
    name,
    phone: cleanPhone,
    email,
    payoutMethod,
    payoutDetails,
  });

  if (!result.ok) {
    return err(result.error || "Could not register.", 400);
  }

  return json(
    {
      success: true,
      pendingApproval: result.account.status === "pending_approval",
      account: {
        id: result.account.id,
        name: result.account.name,
        accountType: result.account.accountType,
        referralCode: result.account.referralCode,
        status: result.account.status,
      },
    },
    201,
  );
}
