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

/* ---- how the ledger is brought in line ---- */

import {
  commissionAdjustments,
  creditedShares,
} from "../../../../lib/business/staff-commission-math.js";

test("a repeat sync with nothing changed writes nothing", () => {
  const targets = commissionTargets(bill, rates, 1);
  const held = new Map([
    ["asha", 50],
    ["ravi", 300],
  ]);

  assert.deepEqual(commissionAdjustments(targets, held, ["asha", "ravi"]), []);
});

test("the first sync earns, a later part payment adds only the difference", () => {
  const first = commissionAdjustments(commissionTargets(bill, rates, 0.5), new Map(), ["asha", "ravi"]);

  assert.deepEqual(first, [
    { staffId: "asha", amount: 25, kind: "earned" },
    { staffId: "ravi", amount: 150, kind: "earned" },
  ]);

  const held = new Map([
    ["asha", 25],
    ["ravi", 150],
  ]);
  const second = commissionAdjustments(commissionTargets(bill, rates, 1), held, ["asha", "ravi"]);

  assert.deepEqual(second, [
    { staffId: "asha", amount: 25, kind: "earned" },
    { staffId: "ravi", amount: 150, kind: "earned" },
  ]);
});

test("cancelling reverses everything that was earned", () => {
  const held = new Map([
    ["asha", 50],
    ["ravi", 300],
  ]);
  const out = commissionAdjustments(
    commissionTargets({ ...bill, status: "cancelled" }, rates, 1),
    held,
    ["asha", "ravi"],
  );

  assert.deepEqual(out, [
    { staffId: "asha", amount: -50, kind: "reversal" },
    { staffId: "ravi", amount: -300, kind: "reversal" },
  ]);
});

test("moving a line to another staff member reverses one and earns the other", () => {
  const moved = {
    ...bill,
    items: [
      { name: "Haircut", qty: 1, unitPrice: 500, staffId: "ravi" },
      { name: "Colour", qty: 2, unitPrice: 750, staffId: "ravi" },
    ],
  };
  const held = new Map([
    ["asha", 50],
    ["ravi", 300],
  ]);
  const out = commissionAdjustments(commissionTargets(moved, rates, 1), held, ["asha", "ravi"]);

  assert.deepEqual(out, [
    { staffId: "asha", amount: -50, kind: "reversal" },
    { staffId: "ravi", amount: 100, kind: "earned" },
  ]);
});

test("a change under one paisa is ignored", () => {
  const out = commissionAdjustments(new Map([["asha", 10.004]]), new Map([["asha", 10]]), ["asha"]);

  assert.deepEqual(out, []);
});

/* ---- the calculation's edges ---- */

test("quantity multiplies the line and money is rounded to paise", () => {
  const targets = commissionTargets(
    {
      status: "completed",
      paymentStatus: "paid",
      items: [{ name: "Spa", qty: 3, unitPrice: 333.33, staffId: "asha" }],
    },
    rates,
    1,
  );

  assert.equal(targets.get("asha"), 100);
});

test("membership discount and redeemed points both reduce the base", () => {
  const targets = commissionTargets(
    {
      ...bill,
      membershipDiscount: 100,
      manualDiscount: 100,
      pointsRedeemed: 10,
      discount: 100,
    },
    rates,
    1,
  );

  // items total 2100, discounts 300, factor 6/7 → Asha 500 * 6/7 * 10%
  assert.equal(targets.get("asha"), 42.86);
});

test("a discount larger than the bill never makes commission negative", () => {
  const targets = commissionTargets({ ...bill, manualDiscount: 99999 }, rates, 1);

  assert.equal(targets.get("asha") || 0, 0);
});

test("a rate of zero or a missing rate earns nothing", () => {
  const targets = commissionTargets(bill, new Map([["asha", 0]]), 1);

  assert.equal(targets.size, 0);
});

test("the paid fraction is clamped between 0 and 1", () => {
  assert.equal(commissionTargets(bill, rates, 5).get("asha"), 50);
  assert.equal(commissionTargets(bill, rates, -1).get("asha") || 0, 0);
});

test("an assigned owner without a rate earns nothing from untagged lines", () => {
  const targets = commissionTargets({ ...bill, assignedStaffId: "owner" }, rates, 1);

  assert.equal(targets.has("owner"), false);
});

/* ---- member stats: a share of each bill ---- */

test("a member is credited with their tagged lines and their share of the bill", () => {
  const [row] = creditedShares(
    [
      {
        total: 1298,
        paymentAmount: 649,
        items: [
          { name: "Manicure", qty: 1, unitPrice: 499, staffId: "asha" },
          { name: "Hair Spa", qty: 1, unitPrice: 799, staffId: "ravi" },
        ],
      },
    ],
    "asha",
  );

  assert.equal(row.tagged, true);
  assert.equal(row.lines.length, 1);
  assert.equal(Math.round(row.total * 100) / 100, 499);
  assert.equal(Math.round(row.paymentAmount * 100) / 100, 249.5);
});

test("an older bill with no tags goes whole to whoever it lists", () => {
  const [row] = creditedShares(
    [{ total: 500, paymentAmount: 500, items: [{ name: "Cut", qty: 1, unitPrice: 500 }] }],
    "asha",
  );

  assert.equal(row.tagged, false);
  assert.equal(row.total, 500);
  assert.equal(row.lines.length, 1);
});

test("a manager earns their rate on the paid part of the bill after discounts", async () => {
  const { managerCommissionTarget } = await import("../../../../lib/business/staff-commission-math.js");
  const order = { status: "completed", paymentStatus: "paid", manualDiscount: 100, items: [{ qty: 2, unitPrice: 500 }] };

  assert.equal(managerCommissionTarget(order, 5, 1), 45);
  assert.equal(managerCommissionTarget(order, 5, 0.5), 22.5);
  assert.equal(managerCommissionTarget({ ...order, status: "cancelled" }, 5, 1), 0);
  assert.equal(managerCommissionTarget(order, null, 1), 0);
});
