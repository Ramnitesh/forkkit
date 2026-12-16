/*
 * A signed-in business user or platform admin setting or changing their own
 * login PIN. A PIN already set has to be given, with the same lockout as at
 * sign-in; a forgotten one is replaced after the caller has verified an OTP to
 * the account's own number (`verified`).
 */
import {
  clearLoginPinFailures,
  hashLoginPin,
  isLoginPinLocked,
  recordLoginPinFailure,
  verifyLoginPin,
} from "./login-pin.js";

/* Wrong-PIN answers are 400: the dashboards read 401 and 403 as a lost session. */
const refused = (error, status = 400) => ({ ok: false, error, status });

export async function changeLoginPin(db, userId, { currentPin, newPin }, pinProblem, { verified = false } = {}) {
  const problem = pinProblem(newPin);

  if (problem) return refused(problem);

  const { rows } = await db.query(
    `SELECT "loginPinHash", "loginPinLockedUntil" FROM users WHERE id = $1`,
    [userId],
  );

  const account = rows[0];

  if (!account) return refused("User not found", 404);

  if (account.loginPinHash && !verified) {
    if (isLoginPinLocked(account)) {
      return refused("Too many incorrect PIN attempts. Try again in 15 minutes.", 429);
    }

    if (!verifyLoginPin(String(currentPin || ""), account.loginPinHash)) {
      await recordLoginPinFailure(db, "users", userId);
      return refused("Current PIN is incorrect");
    }
  }

  await db.query(`UPDATE users SET "loginPinHash" = $1 WHERE id = $2`, [hashLoginPin(newPin), userId]);
  await clearLoginPinFailures(db, "users", userId);

  return { ok: true };
}
