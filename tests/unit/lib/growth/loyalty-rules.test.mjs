import test from "node:test";
import assert from "node:assert/strict";
import { computePointsEarned, resolvePointsRedemption } from "../../../../lib/growth/loyalty-rules.js";

test("minimum order blocks earning", () => {
  assert.equal(computePointsEarned(500, 1, 0), 5);
  assert.equal(computePointsEarned(150, 1, 200), 0);
});

test("redemption respects on/off, minimum and percent cap", () => {
  const l = { redeemEnabled: true, pointValue: 1, minRedeemPoints: 50, maxRedeemPercent: 50 };
  assert.deepEqual(resolvePointsRedemption(100, 1000, l), { points: 100, discount: 100 });
  assert.deepEqual(resolvePointsRedemption(40, 1000, l), { points: 0, discount: 0 });
  assert.deepEqual(resolvePointsRedemption(900, 1000, l), { points: 500, discount: 500 });
  assert.deepEqual(resolvePointsRedemption(100, 1000, { ...l, redeemEnabled: false }), { points: 0, discount: 0 });
});
