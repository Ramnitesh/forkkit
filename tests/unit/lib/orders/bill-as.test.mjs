import test from "node:test";
import assert from "node:assert/strict";

import { readBillAs } from "../../../../lib/orders/gst/bill-as.js";
import { withCheckChar } from "../../../../lib/orders/gst/gstin.js";

test("only the keys sent are read", () => {
  assert.deepEqual(readBillAs({}), { values: {} });
  assert.deepEqual(readBillAs({ docTypeOverride: "receipt" }), { values: { docTypeOverride: "receipt" } });
});

test("blank clears the choice", () => {
  assert.deepEqual(readBillAs({ docTypeOverride: "", buyerGstin: null }), { values: { docTypeOverride: null, buyerGstin: null } });
});

test("a credit note or unknown type cannot be chosen at the counter", () => {
  assert.ok(readBillAs({ docTypeOverride: "credit_note" }).error);
  assert.ok(readBillAs({ docTypeOverride: "invoice" }).error);
});

test("buyer GSTIN is normalised and checked", () => {
  const good = withCheckChar("29AAPFU0939F1Z");

  assert.equal(readBillAs({ buyerGstin: ` ${good.toLowerCase()} ` }).values.buyerGstin, good);
  assert.ok(readBillAs({ buyerGstin: "29AAPFU0939F1Z0" }).error);
});
