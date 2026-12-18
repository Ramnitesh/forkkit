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

test("first, middle and last name columns are joined with spaces", () => {
  const rows = rowsFromTable([
    ["Last Name", "Mobile", "First Name", "Middle Name"],
    ["Verma", 9876543210, "Asha", "K."],
    ["Shah", 9123456780, "Ravi", ""],
    ["", 9988776655, "Meera", ""],
  ]);

  assert.deepEqual(rows.map((row) => row.name), ["Asha K. Verma", "Ravi Shah", "Meera"]);
  assert.deepEqual(rows.columns[0], { label: "Name", from: ["First Name", "Middle Name", "Last Name"], guessed: false });
});

test("one name column in any wording is used as it is", () => {
  for (const heading of ["Name", "Full Name", "Customer", "Client Name", "Guest Name", "Holder"]) {
    const rows = rowsFromTable([[heading, "Phone"], ["  Asha   Verma ", 9876543210]]);
    assert.equal(rows[0].name, "Asha Verma", heading);
  }
});

test("surname, given name and forename headings are understood", () => {
  const rows = rowsFromTable([["Given Name", "Surname", "Contact No"], ["Asha", "Verma", 9876543210]]);

  assert.equal(rows[0].name, "Asha Verma");
});

test("a word repeated across pieces is not doubled", () => {
  const rows = rowsFromTable([["First Name", "Last Name", "Phone"], ["Asha Verma", "Verma", 9876543210]]);

  assert.equal(rows[0].name, "Asha Verma");
});

test("phone and email columns are found by their values when headings say nothing", () => {
  const rows = rowsFromTable([["Who", "Col B", "Col C"], ["Asha Verma", "98765 43210", "asha@example.com"], ["Ravi Shah", "9123456780", "ravi@example.com"]]);

  assert.deepEqual([...rows], [
    { name: "Asha Verma", phone: "98765 43210", email: "asha@example.com" },
    { name: "Ravi Shah", phone: "9123456780", email: "ravi@example.com" },
  ]);
  assert.equal(rows.columns.find((column) => column.label === "Phone").guessed, true);
});

test("a sheet with no header row at all is read by the values", () => {
  const rows = rowsFromTable([["9876543210", "Asha"], ["9123456780", "Ravi"]]);

  assert.deepEqual(rows.map((row) => row.phone), ["9876543210", "9123456780"]);
});
