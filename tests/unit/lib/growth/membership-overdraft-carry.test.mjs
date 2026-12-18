import assert from "node:assert/strict";
import { test } from "node:test";
import { overdraftOf } from "../../../../lib/growth/membership-overdraft-carry.js";

test("overdraftOf is what was drawn beyond what was paid", () => {
  assert.equal(overdraftOf({ amountPaid: 3000, discountReceived: 3100 }), 100);
  assert.equal(overdraftOf({ amountPaid: 3000, discountReceived: 2000 }), 0);
  assert.equal(overdraftOf(null), 0);
});
