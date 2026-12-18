import assert from "node:assert/strict";
import test from "node:test";

import { rowErrors, rowPhone, rowsFromTable } from "../../../../../lib/business/customer-import/rows.mjs";

test("reads a sheet by its headings, wherever the heading row is", () => {
  const rows = rowsFromTable([
    ["Customer list"],
    ["Customer Name", "Mobile No", "Email ID"],
    ["Asha Verma", 9876543210, "asha@example.com"],
    ["", "", ""],
  ]);

  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { name: "Asha Verma", phone: "9876543210", email: "asha@example.com" });
});

test("a sheet without a phone column is refused", () => {
  assert.equal(rowsFromTable([["name", "city"], ["Asha", "Pune"]]), null);
});

test("a valid row has no errors and an international phone", () => {
  const row = { name: "Asha", phone: "98765 43210", email: "" };

  assert.deepEqual(rowErrors(row), []);
  assert.equal(rowPhone(row), "+919876543210");
});

test("names the problems with a row", () => {
  assert.deepEqual(rowErrors({ name: "", phone: "", email: "" }), ["Name is required", "Phone is required"]);
  assert.deepEqual(rowErrors({ name: "A", phone: "123", email: "" }), ["Phone number is not valid"]);
  assert.deepEqual(rowErrors({ name: "A", phone: "9876543210", email: "nope" }), ["Email is not valid"]);
});
