import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { changeLoginPin } from "@/lib/auth/login-pin-change";
import { isValidLoginPin } from "@/lib/auth/login-pin";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * POST /api/business/user/pin - set or change your own login PIN.
 * Body: { currentPin?, newPin }. Every business role, own account only.
 */
export async function POST(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.loginPin, body);
    if (invalid) return invalid;

    const result = await changeLoginPin(getDb(), user.userId, body, (pin) =>
      isValidLoginPin(pin) ? null : "PIN must contain exactly 4 digits",
    );

    return result.ok ? json({ success: true }) : err(result.error, result.status);
  } catch (e) {
    console.error("Login PIN change error:", e);
    return err("Unable to save your PIN", 500);
  }
}
