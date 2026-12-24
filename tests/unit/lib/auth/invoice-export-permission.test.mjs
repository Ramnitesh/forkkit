import assert from "node:assert/strict";
import test from "node:test";

import {
  actionsFor,
  allGrantedKeys,
  canAccess,
  sanitizePermissions,
  tokenHasPermission,
} from "../../../../lib/auth/permissions.js";

test("only invoices has an export action", () => {
  assert.deepEqual(actionsFor("invoices"), ["read", "create", "edit", "delete", "export"]);
  assert.deepEqual(actionsFor("orders"), ["read", "create", "edit", "delete"]);
  assert.ok(allGrantedKeys().includes("invoices:export"));
  assert.ok(!allGrantedKeys().includes("orders:export"));
});

test("export is kept when granted and is not implied by edit", () => {
  assert.deepEqual(sanitizePermissions(["invoices:export"]).sort(), ["invoices:export", "invoices:read"]);

  const edit = sanitizePermissions(["invoices:edit"]);

  assert.ok(!edit.includes("invoices:export"));
  assert.equal(canAccess(edit, "invoices", "export"), false);
});

test("a legacy plain invoices grant still means full access, export included", () => {
  assert.ok(sanitizePermissions(["invoices"]).includes("invoices:export"));
  assert.equal(canAccess(["invoices"], "invoices", "export"), true);
});

test("export on another module is dropped", () => {
  assert.deepEqual(sanitizePermissions(["orders:export"]), []);
});

test("owners and managers export; staff need the grant", () => {
  assert.equal(tokenHasPermission({ role: "manager" }, "invoices", "export"), true);
  assert.equal(tokenHasPermission({ role: "staff", permissions: ["invoices:read"] }, "invoices", "export"), false);
  assert.equal(tokenHasPermission({ role: "staff", permissions: ["invoices:read", "invoices:export"] }, "invoices", "export"), true);
});
