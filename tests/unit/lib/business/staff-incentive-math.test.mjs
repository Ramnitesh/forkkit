import test from "node:test";
import assert from "node:assert/strict";
import {
  bonusFor,
  incentiveNote,
  lineCounts,
  itemIncentiveTarget,
  monthBounds,
  periodBounds,
  periodDates,
  periodKey,
  periodLabel,
  previousKey,
  monthOfDate,
  previousMonth,
  progressFor,
  splitBonus,
} from "../../../../lib/business/staff-incentive-math.js";
import { commissionTargets, managerCommissionTarget } from "../../../../lib/business/staff-commission-math.js";
import { normalizeIncentive, normalizeIncentives, normalizeTeamSettings } from "../../../../lib/business/team-settings.js";

const slabs = [
  { target: 1000, bonus: 100 },
  { target: 5000, bonus: 600 },
];

test("only the highest slab reached pays", () => {
  assert.equal(bonusFor(slabs, 999), 0);
  assert.equal(bonusFor(slabs, 1000), 100);
  assert.equal(bonusFor(slabs, 4999.99), 100);
  assert.equal(bonusFor(slabs, 5000), 600);
  assert.equal(bonusFor(slabs, 90000), 600);
  assert.equal(bonusFor([], 5000), 0);
});

test("progress names the slab reached and the next one", () => {
  assert.deepEqual(progressFor(slabs, 300), { sales: 300, reached: null, next: slabs[0] });
  assert.deepEqual(progressFor(slabs, 1500), { sales: 1500, reached: slabs[0], next: slabs[1] });
  assert.deepEqual(progressFor(slabs, 6000), { sales: 6000, reached: slabs[1], next: null });
});

test("months: bounds are midnight India time, the note and the month before", () => {
  assert.deepEqual(monthBounds("2026-12"), { start: "2026-11-30T18:30:00.000Z", end: "2026-12-31T18:30:00.000Z" });
  assert.equal(previousMonth("2026-01"), "2025-12");
  assert.equal(previousMonth("2026-12"), "2026-11");
  assert.equal(monthOfDate("2026-12-25"), "2026-12");
  assert.equal(incentiveNote("2026-12"), "incentive:2026-12");
});

test("no products or categories chosen counts every line", () => {
  assert.equal(lineCounts({ productIds: [], categoryIds: [] }), null);
});

test("a chosen product or a chosen category counts, anything else does not", () => {
  const counts = lineCounts({ productIds: ["spa"], categoryIds: ["hair"] }, new Map([["cut", "hair"], ["wax", "skin"]]));

  assert.equal(counts({ productId: "spa" }), true);
  assert.equal(counts({ productId: "cut" }), true);
  assert.equal(counts({ productId: "wax" }), false);
  assert.equal(counts({ productId: "other" }), false);
});

const order = {
  status: "completed",
  paymentStatus: "paid",
  items: [
    { productId: "cut", unitPrice: 600, qty: 1, staffId: "s1" },
    { productId: "wax", unitPrice: 400, qty: 1, staffId: "s1" },
  ],
  manualDiscount: 100,
};
const rates = new Map([["s1", 100]]);

test("with no filter the staff base is the whole bill after discounts", () => {
  assert.equal(commissionTargets(order, rates, 1).get("s1"), 900);
});

test("a filter counts only the chosen lines, each carrying its share of the discount", () => {
  const onlyCut = (line) => line.productId === "cut";

  assert.equal(commissionTargets(order, rates, 1, onlyCut).get("s1"), 540);
  assert.equal(commissionTargets(order, rates, 1, () => false).get("s1"), undefined);
});

test("a part-paid bill counts in proportion to what is paid", () => {
  assert.equal(commissionTargets(order, rates, 0.5, (line) => line.productId === "cut").get("s1"), 270);
});

test("a cancelled bill counts nothing", () => {
  assert.equal(commissionTargets({ ...order, status: "cancelled" }, rates, 1).size, 0);
  assert.equal(managerCommissionTarget({ ...order, status: "cancelled" }, 100, 1), 0);
});

test("the manager base follows the same filter and discount share", () => {
  assert.equal(managerCommissionTarget(order, 100, 1), 900);
  assert.equal(managerCommissionTarget(order, 100, 1, (line) => line.productId === "cut"), 540);
  assert.equal(managerCommissionTarget(order, 10, 1), 90);
});

test("an incentive rule is cleaned: positive amounts, sorted, no repeats, at most five", () => {
  const rule = normalizeIncentive({
    enabled: true,
    productIds: ["a", "a", " b ", ""],
    categoryIds: "not a list",
    slabs: [
      { target: 5000, bonus: 600 },
      { target: 1000, bonus: 100 },
      { target: 1000, bonus: 999 },
      { target: -5, bonus: 10 },
      { target: 200, bonus: 0 },
      { target: "x", bonus: 5 },
    ],
  });

  assert.equal(rule.enabled, true);
  assert.deepEqual(rule.productIds, ["a", "b"]);
  assert.deepEqual(rule.categoryIds, []);
  assert.deepEqual(rule.slabs, [{ target: 1000, bonus: 100 }, { target: 5000, bonus: 600 }]);
  assert.equal(normalizeIncentive({ slabs: Array.from({ length: 9 }, (_, i) => ({ target: i + 1, bonus: 1 })) }).slabs.length, 5);
});

test("staff and managers each keep their own rule", () => {
  const rules = normalizeIncentives({
    staff: { enabled: true, slabs: [{ target: 1000, bonus: 100 }] },
    manager: { enabled: false, categoryIds: ["hair"], slabs: [{ target: 90000, bonus: 5000 }] },
  });

  assert.equal(rules.staff.enabled, true);
  assert.deepEqual(rules.staff.slabs, [{ target: 1000, bonus: 100 }]);
  assert.equal(rules.manager.enabled, false);
  assert.deepEqual(rules.manager.categoryIds, ["hair"]);
  assert.deepEqual(rules.manager.slabs, [{ target: 90000, bonus: 5000 }]);
});

test("team settings without an incentive keep both rules off", () => {
  const off = { enabled: false, period: "monthly", productIds: [], categoryIds: [], slabs: [], perItem: { enabled: false, items: [] } };

  assert.deepEqual(normalizeTeamSettings({}).incentive, { staff: off, manager: off });
  assert.equal(normalizeTeamSettings({ incentive: { staff: { enabled: "yes" } } }).incentive.staff.enabled, false);
  assert.equal(normalizeTeamSettings({ incentive: { manager: { enabled: true } } }).incentive.staff.enabled, false);
});

test("a month's bonus is split across the orders by what each sold, adding up exactly", () => {
  const shares = splitBonus(100, [
    { orderId: "a", base: 600 },
    { orderId: "b", base: 300 },
    { orderId: "c", base: 100 },
  ]);

  assert.deepEqual([...shares], [["a", 60], ["b", 30], ["c", 10]]);

  const odd = splitBonus(100, [{ orderId: "a", base: 1 }, { orderId: "b", base: 1 }, { orderId: "c", base: 1 }]);

  assert.equal([...odd.values()].reduce((sum, value) => sum + value, 0), 100);
});

test("no bonus or no sales splits nothing, and an order that sold nothing gets no share", () => {
  assert.equal(splitBonus(0, [{ orderId: "a", base: 500 }]).size, 0);
  assert.equal(splitBonus(100, []).size, 0);
  assert.deepEqual([...splitBonus(100, [{ orderId: "a", base: 0 }, { orderId: "b", base: 50 }])], [["b", 100]]);
});

test("a date falls in its day, week (Monday start), month, quarter and year", () => {
  assert.equal(periodKey("daily", "2026-12-26"), "2026-12-26");
  assert.equal(periodKey("weekly", "2026-12-26"), "W2026-12-21");
  assert.equal(periodKey("weekly", "2026-12-27"), "W2026-12-21");
  assert.equal(periodKey("weekly", "2026-12-28"), "W2026-12-28");
  assert.equal(periodKey("monthly", "2026-12-26"), "2026-12");
  assert.equal(periodKey("quarterly", "2026-12-26"), "2026-Q4");
  assert.equal(periodKey("quarterly", "2026-03-31"), "2026-Q1");
  assert.equal(periodKey("yearly", "2026-12-26"), "2026");
});

test("each period runs from India midnight to the next period's midnight", () => {
  assert.deepEqual(periodBounds("2026-12"), { start: "2026-11-30T18:30:00.000Z", end: "2026-12-31T18:30:00.000Z" });
  assert.deepEqual(periodDates("2026-Q4"), { from: "2026-10-01", to: "2027-01-01" });
  assert.deepEqual(periodDates("W2026-12-28"), { from: "2026-12-28", to: "2027-01-04" });
  assert.deepEqual(periodDates("2026"), { from: "2026-01-01", to: "2027-01-01" });
  assert.deepEqual(periodDates("2026-12-31"), { from: "2026-12-31", to: "2027-01-01" });
});

test("the previous period and the label of each kind", () => {
  assert.equal(previousKey("2026-01"), "2025-12");
  assert.equal(previousKey("2026-Q1"), "2025-Q4");
  assert.equal(previousKey("W2026-12-21"), "W2026-12-14");
  assert.equal(previousKey("2026-03-01"), "2026-02-28");
  assert.equal(previousKey("2026"), "2025");
  assert.equal(periodLabel("2026-12"), "Dec 2026");
  assert.equal(periodLabel("2026-Q4"), "Q4 2026");
  assert.equal(periodLabel("2026"), "2026");
});

test("normalising keeps a valid period and per-item rules, and drops the rest", () => {
  const rule = normalizeIncentive({
    period: "weekly",
    perItem: {
      enabled: true,
      items: [
        { kind: "product", id: "p1", type: "percent", value: 150 },
        { kind: "product", id: "p1", type: "fixed", value: 5 },
        { kind: "category", id: "c1", type: "fixed", value: "20" },
        { kind: "product", id: "p2", type: "fixed", value: 0 },
        { kind: "product", id: "", type: "fixed", value: 5 },
      ],
    },
  });

  assert.equal(rule.period, "weekly");
  assert.equal(normalizeIncentive({ period: "hourly" }).period, "monthly");
  assert.deepEqual(rule.perItem.items, [
    { kind: "product", id: "p1", type: "percent", value: 100 },
    { kind: "category", id: "c1", type: "fixed", value: 20 },
  ]);
});

const bill = {
  status: "completed",
  paymentStatus: "paid",
  items: [
    { productId: "p1", unitPrice: 500, qty: 2, staffId: "s1" },
    { productId: "p2", unitPrice: 300, qty: 1, staffId: "s2" },
    { productId: "p3", unitPrice: 200, qty: 1, staffId: "s1" },
  ],
};

test("a fixed amount is paid for each unit sold, a percent on the line after discounts", () => {
  const items = [
    { kind: "product", id: "p1", type: "fixed", value: 30 },
    { kind: "product", id: "p3", type: "percent", value: 10 },
  ];

  assert.equal(itemIncentiveTarget(bill, { items, memberId: "s1", role: "staff", paidFraction: 1 }), 80);
  assert.equal(itemIncentiveTarget({ ...bill, manualDiscount: 150 }, { items, memberId: "s1", role: "staff", paidFraction: 1 }), 78);
});

test("per-item incentive only counts the member's lines, follows payment, and a category rule loses to a product rule", () => {
  const items = [
    { kind: "category", id: "c1", type: "fixed", value: 10 },
    { kind: "product", id: "p1", type: "fixed", value: 50 },
  ];
  const categoryOf = new Map([["p1", "c1"], ["p2", "c1"]]);

  assert.equal(itemIncentiveTarget(bill, { items, memberId: "s1", role: "staff", paidFraction: 1, categoryOf }), 100);
  assert.equal(itemIncentiveTarget(bill, { items, memberId: "s2", role: "staff", paidFraction: 1, categoryOf }), 10);
  assert.equal(itemIncentiveTarget(bill, { items, memberId: "s1", role: "staff", paidFraction: 0.5, categoryOf }), 50);
  assert.equal(itemIncentiveTarget(bill, { items, memberId: "m1", role: "manager", paidFraction: 1, categoryOf }), 110);
  assert.equal(itemIncentiveTarget({ ...bill, status: "cancelled" }, { items, memberId: "s1", role: "staff", paidFraction: 1, categoryOf }), 0);
  assert.equal(itemIncentiveTarget({ ...bill, paymentStatus: "refunded" }, { items, memberId: "s1", role: "staff", paidFraction: 1, categoryOf }), 0);
});
