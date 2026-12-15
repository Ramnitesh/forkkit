import assert from "node:assert/strict";
import test from "node:test";

import { parseAmount, rowErrors, rowsFromTable } from "../../../../../lib/catalog/import/rows.mjs";

test("reads a sheet by its headings, wherever the heading row is", () => {
  const rows = rowsFromTable([
    ["Sharma Sweets"],
    ["Item Name", "Category", "MRP", "Offer Price", "Qty"],
    ["Kaju Katli", "Sweets", 900, 850, 5],
    ["", "", "", "", ""],
  ]);

  assert.equal(rows.length, 1);
  assert.deepEqual(
    [rows[0].name, rows[0].category, rows[0].price, rows[0].discountPrice, rows[0].stockQty],
    ["Kaju Katli", "Sweets", "900", "850", "5"],
  );
});

test("a sheet without a name column is refused", () => {
  assert.equal(rowsFromTable([["a", "b"], [1, 2]]), null);
});

test("reads prices as they are written", () => {
  assert.equal(parseAmount("₹1,200/-"), 1200);
  assert.equal(parseAmount("Rs. 45.50"), 45.5);
  assert.equal(parseAmount(""), null);
  assert.ok(Number.isNaN(parseAmount("-5")));
  assert.ok(Number.isNaN(parseAmount("80-120")));
});

test("a new product needs name, category and price; an update does not", () => {
  const row = { name: "Tea", category: "", price: "" };
  assert.deepEqual(rowErrors(row, "create"), ["Category is required", "Price is required"]);
  assert.deepEqual(rowErrors(row, "update"), []);
  assert.deepEqual(rowErrors({ ...row, price: "10", discountPrice: "12" }, "update"), [
    "Discount price is above the price",
  ]);
  assert.deepEqual(rowErrors({}, "skip"), []);
});
