import assert from "node:assert/strict";
import test from "node:test";

import {
  amountDue,
  creditLeft,
  groupDue,
  membershipPayable,
  overdrawn,
  paidAmount,
} from "../../../../lib/growth/membership-balance.js";

test("credit comes from what was paid, not the agreed price", () => {
  const row = { pricePaid: 2000, amountPaid: 1200, discountReceived: 0 };
  assert.equal(paidAmount(row), 1200);
  assert.equal(creditLeft(row), 1200);
  assert.equal(amountDue(row), 800);
});

test("credit and due never go below zero, and paise stay exact", () => {
  assert.equal(creditLeft({ amountPaid: 100, discountReceived: 150 }), 0);
  assert.equal(amountDue({ pricePaid: 100, amountPaid: 120 }), 0);
  assert.equal(amountDue({ pricePaid: 100.3, amountPaid: 100.1 }), 0.2);
});

test("a shared member owes nothing alone; the group owes the unfunded price", () => {
  assert.equal(amountDue({ sharedRunId: "r", pricePaid: 2000, amountPaid: 500 }), 0);
  assert.equal(groupDue(2000, 1200), 800);
  assert.equal(groupDue(2000, 2500), 0);
});

const bill = { owed: 900, subtotal: 1000, eligibleAmount: 400, discount: 100 };

test("an unrestricted plan pays the whole bill", () => {
  assert.equal(membershipPayable({ ...bill, eligibleAmount: 1000, restricted: false }), 900);
});

test("a restricted plan pays only the covered lines after their discount", () => {
  assert.equal(membershipPayable({ ...bill, restricted: true }), 300);
  assert.equal(membershipPayable({ ...bill, owed: 200, restricted: true }), 200);
});

test("nothing covered pays nothing", () => {
  assert.equal(membershipPayable({ ...bill, eligibleAmount: 0, discount: 0, restricted: true }), 0);
});

test("credit drawn beyond what was paid shows as overdrawn, while credit left stays at 0", () => {
  const row = { pricePaid: 1000, amountPaid: 0, discountReceived: 120 };

  assert.equal(creditLeft(row), 0);
  assert.equal(overdrawn(row), 120);
  assert.equal(overdrawn({ pricePaid: 1000, amountPaid: 500, discountReceived: 200 }), 0);
  assert.equal(overdrawn({ amountPaid: 1000, discountReceived: 120 }), 0);
  assert.equal(overdrawn(null), 0);
});

test("paying the plan price covers the overdraft first", () => {
  const afterPayment = { pricePaid: 1000, amountPaid: 1000, discountReceived: 120 };

  assert.equal(creditLeft(afterPayment), 880);
  assert.equal(overdrawn(afterPayment), 0);
  assert.equal(amountDue(afterPayment), 0);
});
