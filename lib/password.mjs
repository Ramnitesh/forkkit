import crypto from "crypto";

const SALT_HEX_LENGTH = 32;
const HASH_HEX_LENGTH = 128;
const SALT_PATTERN = new RegExp(`^[0-9a-f]{${SALT_HEX_LENGTH}}$`, "i");
const HASH_PATTERN = new RegExp(`^[0-9a-f]{${HASH_HEX_LENGTH}}$`, "i");

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") {
    return false;
  }

  const [salt, hash, extra] = stored.split(":");

  if (
    extra !== undefined ||
    !SALT_PATTERN.test(salt || "") ||
    !HASH_PATTERN.test(hash || "")
  ) {
    return false;
  }

  const expected = Buffer.from(hash, "hex");
  const actual = crypto.scryptSync(password, salt, 64);

  return crypto.timingSafeEqual(expected, actual);
}
