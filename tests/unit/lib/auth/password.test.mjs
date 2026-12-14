import assert from "node:assert/strict";
import test from "node:test";

import { hashPassword, verifyPassword } from "../../../../lib/auth/password.mjs";

test("valid password hashes verify and wrong passwords do not", () => {
  const stored = hashPassword("correct-password");

  assert.equal(verifyPassword("correct-password", stored), true);
  assert.equal(verifyPassword("wrong-password", stored), false);
});

test("malformed stored password hashes are rejected without throwing", () => {
  const malformedHashes = [
    null,
    undefined,
    "",
    "not-a-hash",
    `${"a".repeat(32)}:short`,
    `${"z".repeat(32)}:${"0".repeat(128)}`,
    `${"a".repeat(32)}:${"g".repeat(128)}`,
    `${"a".repeat(32)}:${"0".repeat(128)}:extra`,
  ];

  for (const stored of malformedHashes) {
    assert.equal(verifyPassword("password", stored), false);
  }
});

test("non-string passwords are rejected", () => {
  const stored = hashPassword("correct-password");

  assert.equal(verifyPassword(null, stored), false);
  assert.equal(verifyPassword(undefined, stored), false);
});
