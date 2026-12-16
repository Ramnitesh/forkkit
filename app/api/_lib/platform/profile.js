/*
 * A platform admin's own account actions, called from
 * app/api/(private)/platform/route.js after it has checked the session.
 */
import { changeLoginPin } from "@/lib/auth/login-pin-change";
import { platformPinProblem } from "@/lib/platform/platform-pin.mjs";
import { json } from "@/api/_lib/platform/shared";

export async function profilePost({ body, auth, db, action }) {
  if (action === "set-login-pin") {
    let verified = false;

    if (body.accessToken) {
      /* Loaded here: it needs the OTP settings, which only a reset uses. */
      const { verifyPhoneAccessToken } = await import("@/api/_lib/auth");

      try {
        await verifyPhoneAccessToken(body.accessToken, auth.user.phone);
        verified = true;
      } catch {
        return json({ error: "Phone verification failed. Request a new OTP." }, 400);
      }
    }

    const result = await changeLoginPin(db, auth.user.id, body, platformPinProblem, { verified });

    return result.ok ? json({ success: true }) : json({ error: result.error }, result.status);
  }
}
