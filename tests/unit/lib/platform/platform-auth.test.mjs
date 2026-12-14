import assert from "node:assert/strict";
import test from "node:test";

import { isActivePlatformAdmin } from "../../../../lib/auth/permissions.js";
import { isPlatformSuperAdmin } from "../../../../lib/platform/platform-permissions.js";
import { requirePlatformAdmin } from "../../../../lib/platform/platformAuth.js";

test("platform OTP eligibility requires an active tenantless admin", () => {
  assert.equal(
    isActivePlatformAdmin({
      role: "admin",
      tenantId: null,
      isActive: true,
    }),
    true,
  );
  assert.equal(
    isActivePlatformAdmin({
      role: "admin",
      tenantId: null,
      isActive: false,
    }),
    false,
  );
  assert.equal(
    isActivePlatformAdmin({
      role: "admin",
      tenantId: "tenant-1",
      isActive: true,
    }),
    false,
  );
});

test("platform authorization rejects disabled admins", () => {
  const result = requirePlatformAdmin({
    id: "admin-1",
    role: "admin",
    tenantId: null,
    isActive: false,
  });

  assert.deepEqual(result, {
    ok: false,
    status: 403,
    error: "Platform admin account is disabled.",
  });
});

test("platform authorization accepts active tenantless admins", () => {
  const user = {
    id: "admin-1",
    role: "admin",
    tenantId: null,
    isActive: true,
  };

  assert.deepEqual(requirePlatformAdmin(user), { ok: true, user });
});

test("platform authorization supports shared section permissions", () => {
  const user = {
    id: "admin-1",
    role: "admin",
    tenantId: null,
    isActive: true,
    platformPermissions: ["whatsapp"],
  };

  assert.deepEqual(
    requirePlatformAdmin(user, ["users", "whatsapp"]),
    { ok: true, user },
  );
  assert.equal(requirePlatformAdmin(user, ["users", "stores"]).ok, false);
});

/* A decision, not an accident: see docs/pending-work.md. */
test("an admin with no permissions listed keeps full access", () => {
  assert.equal(isPlatformSuperAdmin({ role: "admin" }), true);
  assert.equal(isPlatformSuperAdmin({ role: "admin", platformPermissions: [] }), true);
  assert.equal(isPlatformSuperAdmin({ role: "admin", platformPermissions: ["billing"] }), false);
});
