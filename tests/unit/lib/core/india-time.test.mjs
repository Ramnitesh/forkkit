import test from "node:test";
import assert from "node:assert/strict";

import { indiaDate, indiaTime } from "../../../../lib/core/india-time.mjs";

test("the date changes at midnight in India, not at midnight UTC", () => {
  assert.equal(indiaDate(new Date("2026-12-13T18:29:59Z")), "2026-12-13");
  assert.equal(indiaDate(new Date("2026-12-13T18:30:00Z")), "2026-12-14");
  assert.equal(indiaDate(new Date("2026-12-14T00:00:00Z")), "2026-12-14");
});

test("the time is India clock time in 24-hour HH:MM", () => {
  assert.equal(indiaTime(new Date("2026-12-13T03:30:00Z")), "09:00");
  assert.equal(indiaTime(new Date("2026-12-13T18:30:00Z")), "00:00");
  assert.equal(indiaTime(new Date("2026-12-13T12:45:59Z")), "18:15");
});

test("month and year roll over in India time", () => {
  assert.equal(indiaDate(new Date("2026-12-31T19:00:00Z")), "2027-01-01");
});

test("indiaWindowStart: one day starts at India midnight, more days roll back", async () => {
  const { indiaWindowStart } = await import("../../../../lib/core/india-time.mjs");
  const now = new Date("2026-12-23T20:00:00Z");

  assert.equal(indiaWindowStart(1, now), "2026-12-23T18:30:00.000Z");
  assert.equal(indiaWindowStart(7, now), "2026-12-16T20:00:00.000Z");
});
