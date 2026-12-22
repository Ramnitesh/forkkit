import assert from "node:assert/strict";
import test from "node:test";

import {
  staffScopeAllowsRecord,
  staffScopeCanEditRecord,
} from "../../../../lib/auth/staff-record-rules.js";

const bill = {
  assignedStaffId: "asha",
  items: [
    { name: "Cut", staffId: "asha" },
    { name: "Colour", staffId: "ravi" },
    { name: "Product" },
  ],
};

test("owners and managers (no scope) see and change every record", () => {
  assert.equal(staffScopeAllowsRecord(null, bill), true);
  assert.equal(staffScopeCanEditRecord(null, bill), true);
  assert.equal(staffScopeCanEditRecord(null, { assignedStaffId: null, items: [] }), true);
});

test("the assigned staff member can see and change the bill", () => {
  assert.equal(staffScopeAllowsRecord("asha", bill), true);
  assert.equal(staffScopeCanEditRecord("asha", bill), true);
});

test("a staff member tagged on a line can see the bill but not change it", () => {
  assert.equal(staffScopeAllowsRecord("ravi", bill), true);
  assert.equal(staffScopeCanEditRecord("ravi", bill), false);
});

test("a staff member who is neither assigned nor tagged sees nothing", () => {
  assert.equal(staffScopeAllowsRecord("pankaj", bill), false);
  assert.equal(staffScopeCanEditRecord("pankaj", bill), false);
});

test("an unassigned, untagged bill is hidden from staff", () => {
  const open = { assignedStaffId: null, items: [{ name: "Cut" }] };

  assert.equal(staffScopeAllowsRecord("asha", open), false);
  assert.equal(staffScopeCanEditRecord("asha", open), false);
});

test("records without items, or with a malformed list, do not throw", () => {
  assert.equal(staffScopeAllowsRecord("asha", { assignedStaffId: "ravi" }), false);
  assert.equal(staffScopeAllowsRecord("asha", { assignedStaffId: "ravi", items: "nope" }), false);
  assert.equal(staffScopeAllowsRecord("asha", { assignedStaffId: "ravi", items: [null, undefined] }), false);
  assert.equal(staffScopeAllowsRecord("asha", null), false);
});

test("ids are compared as text", () => {
  assert.equal(staffScopeAllowsRecord(7, { assignedStaffId: "7", items: [] }), true);
  assert.equal(staffScopeCanEditRecord("7", { assignedStaffId: 7 }), true);
});
