import assert from "node:assert/strict";
import test from "node:test";

const { periodRange } = await import("../../../../lib/orders/invoice-periods.js");

/* 24 Dec 2026, 11:00 in India. */
const NOW = Date.parse("2026-12-24T05:30:00.000Z");

test("each period is a range of days in India time", () => {
  assert.deepEqual(periodRange("today", NOW), { from: "2026-12-24", to: "2026-12-24" });
  assert.deepEqual(periodRange("week", NOW), { from: "2026-12-18", to: "2026-12-24" });
  assert.deepEqual(periodRange("month", NOW), { from: "2026-12-01", to: "2026-12-24" });
  assert.deepEqual(periodRange("lastMonth", NOW), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(periodRange("year", NOW), { from: "2026-04-01", to: "2026-12-24" });
  assert.deepEqual(periodRange("", NOW), { from: "", to: "" });
});

test("the financial year starts in April, so January belongs to the one before", () => {
  const january = Date.parse("2027-01-15T05:00:00.000Z");

  assert.equal(periodRange("year", january).from, "2026-04-01");
  assert.deepEqual(periodRange("lastMonth", january), { from: "2026-12-01", to: "2026-12-31" });
});

test("just after midnight in India is already tomorrow", () => {
  assert.equal(periodRange("today", Date.parse("2026-12-24T19:00:00.000Z")).from, "2026-12-25");
});
