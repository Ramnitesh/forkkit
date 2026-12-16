import test from "node:test";
import assert from "node:assert/strict";
import { computePointsDiscount, computePointsEarned, resolvePointsRedemption } from "../../../../lib/growth/loyalty-rules.js";

const rules = { redeemEnabled: true, pointValue: 1, minRedeemPoints: 50, maxRedeemPercent: 50 };
const nothing = { points: 0, discount: 0 };

test("points are earned per 100 spent, rounded down", () => {
  assert.equal(computePointsEarned(1000, 2), 20);
  assert.equal(computePointsEarned(199, 1), 1);
  assert.equal(computePointsEarned(99, 1), 0);
});

test("a zero, negative or missing rate earns nothing", () => {
  for (const rate of [0, -1, undefined, null]) assert.equal(computePointsEarned(1000, rate), 0, `rate ${rate}`);
});

test("the minimum order is inclusive", () => {
  assert.equal(computePointsEarned(199.99, 1, 200), 0);
  assert.equal(computePointsEarned(200, 1, 200), 2);
});

test("points are worth their value, whole points only", () => {
  assert.equal(computePointsDiscount(10, 0.25), 2.5);
  assert.equal(computePointsDiscount(10.9, 1), 10);
  assert.equal(computePointsDiscount(-5, 1), 0);
});

test("the minimum points to redeem is inclusive", () => {
  assert.deepEqual(resolvePointsRedemption(49, 1000, rules), nothing);
  assert.deepEqual(resolvePointsRedemption(50, 1000, rules), { points: 50, discount: 50 });
});

test("the percent cap limits both the discount and the points taken", () => {
  assert.deepEqual(resolvePointsRedemption(900, 1000, rules), { points: 500, discount: 500 });
  assert.deepEqual(resolvePointsRedemption(900, 1000, { ...rules, maxRedeemPercent: 100 }), { points: 900, discount: 900 });
});

test("a capped discount never takes more points than were offered", () => {
  const paise = { ...rules, minRedeemPoints: 0, pointValue: 0.3, maxRedeemPercent: 100 };
  const { points, discount } = resolvePointsRedemption(7, 2, paise);
  assert.equal(discount, 2);
  assert.equal(points, 7);
});

test("nothing is redeemed when the rules or the request do not allow it", () => {
  assert.deepEqual(resolvePointsRedemption(100, 1000, { ...rules, redeemEnabled: false }), nothing);
  assert.deepEqual(resolvePointsRedemption(100, 1000, { ...rules, pointValue: 0 }), nothing);
  assert.deepEqual(resolvePointsRedemption(100, 1000, { ...rules, maxRedeemPercent: 0 }), nothing);
  assert.deepEqual(resolvePointsRedemption(100, 0, rules), nothing);
  assert.deepEqual(resolvePointsRedemption(100, 1000, undefined), nothing);
  for (const requested of [0, -100, undefined, "abc"]) {
    assert.deepEqual(resolvePointsRedemption(requested, 1000, rules), nothing, `requested ${requested}`);
  }
});
