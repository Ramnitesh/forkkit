/*
 * Encrypt small secrets (a business's payment-gateway key) before they are
 * stored. AES-256-GCM; the key comes from SECRETS_ENCRYPTION_KEY, a base64
 * string that decodes to 32 bytes (generate one with `openssl rand -base64 32`).
 * Output is "v1.<iv>.<tag>.<ciphertext>", all base64url.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function loadKey() {
  const raw = process.env.SECRETS_ENCRYPTION_KEY || "";
  const key = Buffer.from(raw, "base64");

  if (key.length !== 32) {
    throw new Error(
      "SECRETS_ENCRYPTION_KEY must be a base64 string that decodes to 32 bytes.",
    );
  }

  return key;
}

export function secretBoxConfigured() {
  try {
    loadKey();
    return true;
  } catch {
    return false;
  }
}

export function encryptSecret(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", loadKey(), iv);
  const data = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);

  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    data.toString("base64url"),
  ].join(".");
}

export function decryptSecret(stored) {
  const [version, iv, tag, data] = String(stored || "").split(".");

  if (version !== "v1" || !iv || !tag || !data) {
    throw new Error("Stored secret is not in a readable format.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    loadKey(),
    Buffer.from(iv, "base64url"),
  );

  decipher.setAuthTag(Buffer.from(tag, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
