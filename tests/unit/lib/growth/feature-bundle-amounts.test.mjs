import assert from "node:assert/strict";
import test from "node:test";

import { splitBundleAmount } from "../../../../lib/growth/feature-bundle-amounts.js";

const sum = (amounts) => Math.round(amounts.reduce((total, amount) => total + amount, 0) * 100) / 100;

test("a full-price bundle books each feature at its own price", () => {
  assert.deepEqual(splitBundleAmount([500, 1000], 1500), [500, 1000]);
});

test("a discount is shared in proportion, even when it exceeds the first price", () => {
  assert.deepEqual(splitBundleAmount([500, 1000], 750), [250, 500]);
  assert.deepEqual(splitBundleAmount([500, 1000], 0), [0, 0]);
});

test("amounts add up to what was paid despite rounding", () => {
  for (const paid of [100, 0.01, 999.99, 1234.57]) {
    const amounts = splitBundleAmount([333, 333, 333], paid);
    assert.equal(sum(amounts), paid);
    assert.ok(amounts.every((amount) => amount >= 0));
  }
});

test("with no catalog prices the sum is kept on one feature", () => {
  assert.deepEqual(splitBundleAmount([0, 0], 200), [200, 0]);
});
