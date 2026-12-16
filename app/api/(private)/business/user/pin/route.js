import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireAuth, verifyPhoneAccessToken } from "@/api/_lib/auth";
import { changeLoginPin } from "@/lib/auth/login-pin-change";
import { isValidLoginPin } from "@/lib/auth/login-pin";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * POST /api/business/user/pin - set or change your own login PIN.
 * Body: { newPin, currentPin? | accessToken? }. Every business role, own account
 * only. `accessToken` (from an OTP to your own number) replaces a forgotten PIN.
 */
export async function POST(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.loginPin, body);
    if (invalid) return invalid;

    const db = getDb();
    let verified = false;

    if (body.accessToken) {
      const { rows } = await db.query(`SELECT phone FROM users WHERE id = $1`, [user.userId]);

      try {
        await verifyPhoneAccessToken(body.accessToken, rows[0]?.phone);
        verified = true;
      } catch {
        return err("Phone verification failed. Request a new OTP.", 400);
      }
    }

    const result = await changeLoginPin(
      db,
      user.userId,
      body,
      (pin) => (isValidLoginPin(pin) ? null : "PIN must contain exactly 4 digits"),
      { verified },
    );

    return result.ok ? json({ success: true }) : err(result.error, result.status);
  } catch (e) {
    console.error("Login PIN change error:", e);
    return err("Unable to save your PIN", 500);
  }
}
