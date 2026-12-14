/* Plain booking times are read as Indian time, whatever zone the server is in. */
import assert from "node:assert/strict";
import test from "node:test";

import { storeClock, storeInstant, storeNow } from "../../../../lib/core/store-time.mjs";

process.env.TZ = "UTC";
delete process.env.STORE_UTC_OFFSET;

const sevenPm = Date.parse("2026-12-20T13:30:00.000Z");

test("every saved shape of 7 pm in India is the same instant", () => {
  for (const value of [
    "2026-12-20T19:00",
    "2026-12-20T19:00:00",
    "2026-12-20 19:00:00",
    "2026-12-20T19:00:00+05:30",
    "2026-12-20T13:30:00.000Z",
  ]) {
    assert.equal(storeInstant(value), sevenPm, value);
  }
});

test("the store clock shows Indian date, time and weekday", () => {
  assert.deepEqual(storeClock(Date.parse("2026-12-20T20:00:00.000Z")), {
    date: "2026-12-21",
    minutes: 90,
    dayOfWeek: 1,
  });
});

test("a time that cannot be read is not a number", () => {
  assert.ok(Number.isNaN(storeInstant("soon")));
  assert.ok(Number.isNaN(storeInstant("")));
});

test("the offset can be changed", () => {
  process.env.STORE_UTC_OFFSET = "+00:00";
  assert.equal(storeInstant("2026-12-20T13:30"), sevenPm);
  delete process.env.STORE_UTC_OFFSET;
});

test("opening hours are read on the store clock", () => {
  const now = storeNow(Date.parse("2026-12-20T20:00:00.000Z"));
  assert.deepEqual([now.getDate(), now.getDay(), now.getHours(), now.getMinutes()], [21, 1, 1, 30]);
});
