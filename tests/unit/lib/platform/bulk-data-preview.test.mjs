import assert from "node:assert/strict";
import test from "node:test";
import { buildPreviewData } from "../../../../lib/platform/bulk-data-preview.js";

const preview = (product) =>
  buildPreviewData({
    uploadedCategories: [{ name: "Cakes" }],
    uploadedProducts: [{ category: "Cakes", name: "Truffle", ...product }],
    existingCategories: [],
    existingProducts: [],
  }).products[0];

test("a negative price or discount is an error", () => {
  assert.deepEqual(preview({ price: -5 }).errors, ["Price cannot be negative"]);
  assert.deepEqual(preview({ price: "₹-450" }).errors, ["Price cannot be negative"]);
  assert.deepEqual(preview({ price: 100, discountPrice: -1 }).errors, [
    "Discount price cannot be negative",
  ]);
});

test("zero and ordinary prices stay ready", () => {
  assert.equal(preview({ price: 0 }).status, "Ready");
  assert.equal(preview({ price: 100, discountPrice: 80 }).status, "Ready");
});
