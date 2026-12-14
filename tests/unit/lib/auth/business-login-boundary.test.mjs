import assert from "node:assert/strict";
import test from "node:test";

import {
  canLogin,
  getEffectivePermissions,
  isPlatformAdmin,
} from "../../../../lib/auth/permissions.js";
import {
  tenantSuspendedError,
  resolveTenantAccess,
} from "../../../../lib/auth/tenant-access-pure.mjs";

test("business login rejects platform admins before tenant lookup", () => {
  const platformAdmin = {
    role: "admin",
    tenantId: null,
    isActive: true,
  };

  assert.equal(isPlatformAdmin(platformAdmin), true);
  assert.equal(canLogin(platformAdmin), false);
});

test("business login rejects disabled and unknown-role users", () => {
  assert.equal(
    canLogin({ role: "owner", tenantId: "tenant-1", isActive: false }),
    false,
  );
  assert.equal(
    canLogin({ role: "unknown", tenantId: "tenant-1", isActive: true }),
    false,
  );
  assert.equal(
    canLogin({ role: "staff", tenantId: "tenant-1", isActive: true }),
    true,
  );
});

test("effective permissions preserve owner, manager, and staff behavior", () => {
  assert.equal(
    getEffectivePermissions({ role: "owner" }).includes("orders:read"),
    true,
  );
  assert.equal(
    getEffectivePermissions({ role: "manager" }).includes("staff:read"),
    true,
  );
  assert.deepEqual(
    getEffectivePermissions({
      role: "staff",
      permissions: ["orders"],
    }),
    [
      "orders:read",
      "orders:create",
      "orders:edit",
      "orders:delete",
    ],
  );
});

test("suspended tenant response preserves machine-readable contract", () => {
  assert.deepEqual(
    tenantSuspendedError({
      status: "suspended",
      reason: "Maintenance",
    }),
    {
      error: "tenant_suspended",
      message: "Maintenance",
      status: "suspended",
    },
  );
});

test("tenant access resolves missing, active, and suspended rows", () => {
  assert.deepEqual(resolveTenantAccess(null), {
    status: "active",
    suspendedAt: null,
    reason: null,
  });
  assert.deepEqual(
    resolveTenantAccess({ status: "active" }),
    { status: "active", suspendedAt: null, reason: null },
  );
  assert.deepEqual(
    resolveTenantAccess({
      status: "suspended",
      suspendedAt: "2026-12-12T10:00:00.000Z",
      suspensionReason: "Maintenance",
    }),
    {
      status: "suspended",
      suspendedAt: "2026-12-12T10:00:00.000Z",
      reason: "Maintenance",
    },
  );
});
