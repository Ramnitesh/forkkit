import test from "node:test";
import assert from "node:assert/strict";
import { estimateDiscount } from "../../../../lib/growth/membership-scope.js";

const lines = [
  { productId: "cut", name: "Haircut", qty: 1, unitPrice: 400 },
  { productId: "oil", name: "Hair oil", qty: 2, unitPrice: 300 },
];
const member = { discountPercent: 10, contributed: 1000, remaining: 1000, coveredProductIds: null };

test("a plan with no scope covers every line", () => {
  assert.equal(estimateDiscount(lines, member).discount, 100);
});

test("a scoped plan discounts only covered lines", () => {
  const result = estimateDiscount(lines, { ...member, coveredProductIds: ["cut"] });
  assert.deepEqual([result.discount, result.coveredCount], [40, 1]);
});

test("a scope with nothing in the cart gives no discount", () => {
  assert.equal(estimateDiscount(lines, { ...member, coveredProductIds: [] }).discount, 0);
});

test("the discount never passes the balance left", () => {
  assert.equal(estimateDiscount(lines, { ...member, remaining: 25 }).discount, 25);
  assert.equal(estimateDiscount(lines, { ...member, remaining: 0 }).discount, 0);
});

test("a free plan has no balance to run out of", () => {
  assert.equal(estimateDiscount(lines, { ...member, contributed: 0, remaining: 0 }).discount, 100);
});

test("the per-item limit blocks the discount", () => {
  const limited = { ...member, maxUsesPerItem: 2, itemUses: { cut: 2 } };
  assert.match(estimateDiscount(lines, limited).reason, /Haircut/);
});
