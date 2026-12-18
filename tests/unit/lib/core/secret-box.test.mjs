import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

process.env.SECRETS_ENCRYPTION_KEY = randomBytes(32).toString("base64");

const { decryptSecret, encryptSecret, secretBoxConfigured } = await import(
  "../../../../lib/core/secret-box.mjs"
);

test("a secret survives a round trip and is not stored in the clear", () => {
  const stored = encryptSecret("cfsk_ma_test_abc123");

  assert.ok(secretBoxConfigured());
  assert.ok(!stored.includes("cfsk_ma_test_abc123"));
  assert.equal(decryptSecret(stored), "cfsk_ma_test_abc123");
});

test("the same secret encrypts differently each time", () => {
  assert.notEqual(encryptSecret("x-secret"), encryptSecret("x-secret"));
});

test("a tampered value is refused", () => {
  const parts = encryptSecret("x-secret").split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");

  assert.throws(() => decryptSecret(parts.join(".")));
});
