import test from "node:test";
import assert from "node:assert/strict";
import { stampPayments } from "../../../../lib/payments/payment-stamps.js";

test("a resent row keeps its stored date and a new row gets one", () => {
  const stored = [{ method: "cash", amount: 200, at: "2026-01-01T00:00:00.000Z" }, { method: "card", amount: 50 }];
  const rows = stampPayments(
    [{ method: "cash", amount: 200 }, { method: "card", amount: 50 }, { method: "upi", amount: 300 }],
    stored,
    "2026-02-02T00:00:00.000Z",
  );

  assert.deepEqual(rows.map((row) => row.at), ["2026-01-01T00:00:00.000Z", undefined, "2026-02-02T00:00:00.000Z"]);
});
