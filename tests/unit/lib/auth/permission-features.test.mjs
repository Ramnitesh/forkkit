import assert from "node:assert/strict";
import { test } from "node:test";
import { availablePermissions } from "../../../../lib/auth/permission-features.js";

const all = ["orders", "products", "customers", "wallet", "membership", "coupons", "invoices", "inventory", "outlets", "resources", "staff"].map((key) => ({ key }));
const keys = (list) => list.map((p) => p.key);

test("only features the business has switched on can be granted", () => {
  const got = availablePermissions(all, ["customers", "membership"]);
  assert.deepEqual(keys(got), ["orders", "products", "customers", "membership", "staff"]);
});

test("the wallet permission follows the customerWallet feature", () => {
  assert.ok(keys(availablePermissions(all, ["customerWallet"])).includes("wallet"));
  assert.ok(!keys(availablePermissions(all, ["wallet"])).includes("wallet"));
});

test("resources are open to accommodation businesses without bookings", () => {
  assert.ok(!keys(availablePermissions(all, [])).includes("resources"));
  assert.ok(keys(availablePermissions(all, [], { isAccommodation: true })).includes("resources"));
});

test("no enabled list leaves only the core permissions", () => {
  assert.deepEqual(keys(availablePermissions(all, undefined)), ["orders", "products", "staff"]);
});
