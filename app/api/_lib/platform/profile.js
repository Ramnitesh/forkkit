/*
 * A platform admin's own account actions, called from
 * app/api/(private)/platform/route.js after it has checked the session.
 */
import { changeLoginPin } from "@/lib/auth/login-pin-change";
import { platformPinProblem } from "@/lib/platform/platform-pin.mjs";
import { json } from "@/api/_lib/platform/shared";

export async function profilePost({ body, auth, db, action }) {
  if (action === "set-login-pin") {
    const result = await changeLoginPin(db, auth.user.id, body, platformPinProblem);

    return result.ok ? json({ success: true }) : json({ error: result.error }, result.status);
  }
}
