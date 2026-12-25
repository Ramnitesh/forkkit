import test from "node:test";
import assert from "node:assert/strict";
import { newMembershipPart, priorMembershipRecord } from "../../../../lib/orders/order-membership-draws.js";

const order = {
  items: [
    { productId: "dal", name: "Dal Fry", qty: 1, unitPrice: 100 },
    { productId: "tikka", name: "Chicken Tikka", qty: 1, unitPrice: 200 },
  ],
  membershipDiscount: 120,
  total: 189,
};

const none = { draws: 0, discount: 0, total: 0, items: {} };

test("the first draw records the whole order", () => {
  const part = newMembershipPart(order, none);

  assert.equal(part.itemsUsed.length, 2);
  assert.equal(part.discountAmount, 120);
  assert.equal(part.totalAmount, 189);
});

test("a later draw records only the items, discount and bill not yet counted", () => {
  const prior = { draws: 1, discount: 40, total: 63, items: { dal: 1 } };
  const part = newMembershipPart(order, prior);

  assert.deepEqual(
    part.itemsUsed.map((item) => [item.productId, item.qty, item.amount]),
    [["tikka", 1, 200]],
  );
  assert.equal(part.discountAmount, 80);
  assert.equal(part.totalAmount, 126);
});

test("a quantity raised after a draw counts only the extra units", () => {
  const prior = { draws: 1, discount: 0, total: 0, items: { dal: 1 } };
  const part = newMembershipPart(
    { ...order, items: [{ productId: "dal", name: "Dal Fry", qty: 3, unitPrice: 100 }] },
    prior,
  );

  assert.deepEqual(part.itemsUsed.map((item) => item.qty), [2]);
});

test("nothing new is never negative", () => {
  const prior = { draws: 1, discount: 500, total: 900, items: { dal: 1, tikka: 1 } };
  const part = newMembershipPart(order, prior);

  assert.equal(part.itemsUsed.length, 0);
  assert.equal(part.discountAmount, 0);
  assert.equal(part.totalAmount, 0);
});

test("earlier draws are summed from the order's usage rows", async () => {
  const db = {
    query: async () => ({
      rows: [
        { itemsUsed: [{ productId: "dal", qty: 1 }], discountAmount: 40, totalAmount: 63 },
        { itemsUsed: [{ productId: "dal", qty: 1 }, { productId: "tikka", qty: 2 }], discountAmount: 10, totalAmount: 20 },
      ],
    }),
  };
  const prior = await priorMembershipRecord(db, "t1", "o1");

  assert.equal(prior.draws, 2);
  assert.equal(prior.discount, 50);
  assert.equal(prior.total, 83);
  assert.deepEqual(prior.items, { dal: 2, tikka: 2 });
});
