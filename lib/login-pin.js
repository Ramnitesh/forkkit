import { hashPassword, verifyPassword } from "./auth.js";

const PIN_LOCK_THRESHOLD = 5;

export function isValidLoginPin(pin) {
  return typeof pin === "string" && /^\d{6}$/.test(pin);
}

export function hashLoginPin(pin) {
  return hashPassword(pin);
}

export function verifyLoginPin(pin, storedHash) {
  if (!isValidLoginPin(pin) || !storedHash) return false;
  return verifyPassword(pin, storedHash);
}

export function isLoginPinLocked(account) {
  return Boolean(
    account.loginPinLockedUntil &&
      new Date(account.loginPinLockedUntil).getTime() > Date.now(),
  );
}

export async function recordLoginPinFailure(db, table, accountId) {
  if (!["users", "partner_accounts"].includes(table)) {
    throw new Error("Unsupported PIN account table");
  }

  await db.query(
    `
      UPDATE "${table}"
      SET "loginPinFailedAttempts" = "loginPinFailedAttempts" + 1,
          "loginPinLockedUntil" = CASE
            WHEN "loginPinFailedAttempts" + 1 >= $1
              THEN NOW() + INTERVAL '15 minutes'
            ELSE "loginPinLockedUntil"
          END
      WHERE id = $2
    `,
    [PIN_LOCK_THRESHOLD, accountId],
  );
}

export async function clearLoginPinFailures(db, table, accountId) {
  if (!["users", "partner_accounts"].includes(table)) {
    throw new Error("Unsupported PIN account table");
  }

  await db.query(
    `
      UPDATE "${table}"
      SET "loginPinFailedAttempts" = 0,
          "loginPinLockedUntil" = NULL
      WHERE id = $1
    `,
    [accountId],
  );
}
