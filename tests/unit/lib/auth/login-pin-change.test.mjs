import assert from "node:assert/strict";
import test from "node:test";

import { changeLoginPin } from "../../../../lib/auth/login-pin-change.js";
import { hashLoginPin } from "../../../../lib/auth/login-pin.js";

const account = { loginPinHash: hashLoginPin("1111"), loginPinLockedUntil: null };
const db = { query: async () => ({ rows: [account] }) };
const ok = () => null;

test("changing a PIN needs the current one", async () => {
  const result = await changeLoginPin(db, "u", { currentPin: "9999", newPin: "2222" }, ok);
  assert.equal(result.ok, false);
});

test("an OTP-verified owner replaces a forgotten PIN", async () => {
  const result = await changeLoginPin(db, "u", { newPin: "2222" }, ok, { verified: true });
  assert.deepEqual(result, { ok: true });
});
