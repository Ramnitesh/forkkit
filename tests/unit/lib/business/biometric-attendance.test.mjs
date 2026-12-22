import test from "node:test";
import assert from "node:assert/strict";

import {
  parseAttLog,
  applyPunch,
} from "../../../../lib/business/biometric-attendance.js";

test("parseAttLog reads tab-separated lines and skips bad ones", () => {
  const body = [
    "12\t2026-12-22 18:05:00\t0\t1",
    "garbage",
    "\t2026-12-22 09:00:00\t0",
    "12\t2026-12-22 09:03:41\t0\t1\t0\t0",
    "7\tnot-a-date\t0",
  ].join("\r\n");

  const punches = parseAttLog(body);

  assert.deepEqual(
    punches.map((p) => [p.pin, p.date, p.time]),
    [
      ["12", "2026-12-22", "09:03"],
      ["12", "2026-12-22", "18:05"],
    ],
  );
});

test("parseAttLog handles empty input", () => {
  assert.deepEqual(parseAttLog(""), []);
  assert.deepEqual(parseAttLog(null), []);
});

test("first punch checks in, later punches move check-out", () => {
  let rec = applyPunch(null, "09:03");
  assert.deepEqual(rec, { checkIn: "09:03", checkOut: null, changed: true });

  rec = applyPunch(rec, "13:00");
  assert.equal(rec.checkOut, "13:00");

  rec = applyPunch(rec, "18:10");
  assert.equal(rec.checkOut, "18:10");
  assert.equal(rec.checkIn, "09:03");
});

test("double taps within two minutes change nothing", () => {
  const first = applyPunch(null, "09:03");
  assert.equal(applyPunch(first, "09:04").changed, false);

  const out = applyPunch(first, "18:00");
  assert.equal(applyPunch(out, "18:01").changed, false);
});

test("an earlier punch replayed late becomes the check-in", () => {
  const rec = applyPunch({ checkIn: "10:00", checkOut: "18:00" }, "09:15");
  assert.equal(rec.checkIn, "09:15");
  assert.equal(rec.checkOut, "18:00");
});

test("a replayed punch between in and out is ignored", () => {
  const rec = applyPunch({ checkIn: "09:00", checkOut: "18:00" }, "12:00");
  assert.equal(rec.changed, false);
});

test("parseAttLog reads a USB export with padded PINs and a larger limit", () => {
  const lines = [];
  for (let i = 0; i < 1500; i += 1) {
    const min = String(i % 60).padStart(2, "0");
    lines.push(`      7\t2026-12-22 09:${min}:00\t1\t0\t0\t0`);
  }
  const body = lines.join("\r\n") + "\r\n";

  assert.equal(parseAttLog(body).length, 1000);
  const all = parseAttLog(body, 3000);
  assert.equal(all.length, 1500);
  assert.equal(all[0].pin, "7");
});
