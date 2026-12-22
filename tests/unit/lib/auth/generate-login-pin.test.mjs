import assert from "node:assert/strict";
import { test } from "node:test";
import { generateLoginPin, isWeakPin } from "../../../../lib/auth/generate-login-pin.js";
import { isValidLoginPin } from "../../../../lib/auth/login-pin.js";

test("easy PINs are weak", () => {
  for (const pin of ["0000", "7777", "1234", "6789", "4321", "9876"]) assert.equal(isWeakPin(pin), true, pin);
  for (const pin of ["1357", "0482", "2580"]) assert.equal(isWeakPin(pin), false, pin);
});

test("a generated PIN is four digits, keeps leading zeros and skips weak ones", () => {
  for (let i = 0; i < 200; i += 1) {
    const pin = generateLoginPin();
    assert.equal(isValidLoginPin(pin), true);
    assert.equal(isWeakPin(pin), false);
  }
  const picks = [0, 1234, 42];
  assert.equal(generateLoginPin(() => picks.shift()), "0042");
});
