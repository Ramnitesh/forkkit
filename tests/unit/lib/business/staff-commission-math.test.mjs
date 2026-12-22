import assert from "node:assert/strict";
import test from "node:test";

import { commissionTargets, tagUntaggedLines } from "../../../../lib/business/staff-commission-math.js";

const rates = new Map([
  ["asha", 10],
  ["ravi", 20],
]);

const bill = {
  status: "completed",
  paymentStatus: "paid",
  items: [
    { name: "Haircut", qty: 1, unitPrice: 500, staffId: "asha" },
    { name: "Colour", qty: 2, unitPrice: 750, staffId: "ravi" },
    { name: "Product", qty: 1, unitPrice: 100 },
  ],
};

test("each tagged staff member earns their rate on their own lines", () => {
  const targets = commissionTargets(bill, rates, 1);

  assert.equal(targets.get("asha"), 50);
  assert.equal(targets.get("ravi"), 300);
  assert.equal(targets.size, 2);
});

test("discounts reduce the base in proportion", () => {
  const targets = commissionTargets({ ...bill, manualDiscount: 210 }, rates, 1);

  // items total 2100, net factor 0.9
  assert.equal(targets.get("asha"), 45);
  assert.equal(targets.get("ravi"), 270);
});

test("a part-paid bill earns in proportion to what is paid", () => {
  const targets = commissionTargets(bill, rates, 0.5);

  assert.equal(targets.get("asha"), 25);
});

test("a cancelled or refunded bill earns nothing", () => {
  assert.equal(commissionTargets({ ...bill, status: "cancelled" }, rates, 1).size, 0);
  assert.equal(commissionTargets({ ...bill, paymentStatus: "refunded" }, rates, 1).size, 0);
});

test("staff without a rate, and resource lines, earn nothing", () => {
  const targets = commissionTargets(
    {
      ...bill,
      items: [
        { name: "Chair", qty: 1, unitPrice: 100, staffId: "asha", _resource: true },
        { name: "Cut", qty: 1, unitPrice: 100, staffId: "nobody" },
      ],
    },
    rates,
    1,
  );

  assert.equal(targets.size, 0);
});

test("an unpaid bill earns nothing yet", () => {
  assert.equal(commissionTargets(bill, rates, 0).get("asha") || 0, 0);
});

test("untagged lines go to the bill's assigned staff; tags win", () => {
  const targets = commissionTargets(
    { ...bill, assignedStaffId: "asha" },
    rates,
    1,
  );

  // Asha: her own tagged Haircut (50) plus the untagged Product (10)
  assert.equal(targets.get("asha"), 60);
  assert.equal(targets.get("ravi"), 300);
});

test("a bill with only an assigned staff earns them commission on every line", () => {
  const targets = commissionTargets(
    {
      status: "completed",
      paymentStatus: "paid",
      assignedStaffId: "ravi",
      items: [{ name: "Cut", qty: 1, unitPrice: 500 }],
    },
    rates,
    1,
  );

  assert.equal(targets.get("ravi"), 100);
});

test("closing a bill tags only the untagged service lines to the prior staff", () => {
  const { items, changed } = tagUntaggedLines(
    [
      { name: "Cut", qty: 1, unitPrice: 100 },
      { name: "Colour", qty: 1, unitPrice: 200, staffId: "ravi" },
      { name: "Chair", qty: 1, unitPrice: 0, _resource: true },
    ],
    "asha",
  );

  assert.equal(changed, true);
  assert.equal(items[0].staffId, "asha");
  assert.equal(items[1].staffId, "ravi");
  assert.equal(items[2].staffId, undefined);
  assert.equal(tagUntaggedLines(items, "asha").changed, false);
});
