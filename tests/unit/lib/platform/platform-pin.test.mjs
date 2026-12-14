import assert from "node:assert/strict";
import test from "node:test";
import { platformPinProblem } from "../../../../lib/platform/platform-pin.mjs";

test("a platform PIN is four digits and not an obvious one", () => {
  assert.equal(platformPinProblem("4829"), null);
  for (const pin of ["482", "482a", "482915", "", undefined, 4829]) {
    assert.match(platformPinProblem(pin), /exactly 4 digits/);
  }
  for (const pin of ["0000", "1234", "6789", "4321"]) {
    assert.match(platformPinProblem(pin), /harder to guess/);
  }
});
