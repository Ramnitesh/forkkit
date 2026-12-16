import assert from "node:assert/strict";
import test from "node:test";

import { rankMemberships } from "../../../../lib/growth/membership-choice.js";

const cart = [{ productId: "coffee", qty: 1, unitPrice: 900 }];
const plan = (id, extra) => ({
  id,
  discountPercent: 0,
  contributed: 2000,
  remaining: 2000,
  coveredProductIds: null,
  expiresAt: "2027-12-01",
  ...extra,
});
const order = (memberships) => rankMemberships(memberships, cart).map((choice) => choice.membership.id);

test("the one covering more of the bill comes first", () => {
  assert.deepEqual(order([plan("low", { remaining: 500 }), plan("high", { remaining: 1200 })]), ["high", "low"]);
});

test("between equals, the one expiring soonest is used first", () => {
  assert.deepEqual(order([plan("later"), plan("sooner", { expiresAt: "2027-01-01" })]), ["sooner", "later"]);
});

test("a plan that covers nothing in the cart goes last with its reason", () => {
  const [first, last] = rankMemberships([plan("tea", { coveredProductIds: ["tea"] }), plan("any")], cart);
  assert.equal(first.membership.id, "any");
  assert.equal(last.usable, false);
  assert.ok(last.reason);
});
