import test from "node:test";
import assert from "node:assert/strict";
import { billableItems } from "../../../../lib/orders/order-items.js";

test("a free resource is left off the bill; priced ones and free products stay", () => {
  const items = [
    { name: "Free table", resourceId: "r1", _resource: true, unitPrice: 0 },
    { name: "Room", resourceId: "r2", _resource: true, unitPrice: 900 },
    { name: "Free sample", productId: "p1", unitPrice: 0 },
  ];

  assert.deepEqual(billableItems(items).map((item) => item.name), ["Room", "Free sample"]);
});
