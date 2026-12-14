import assert from "node:assert/strict";
import test from "node:test";

import {
  findActivePlatformAdminByPhone,
  findPlatformAdminLoginUserByPhone,
} from "../../../../lib/platform/platform-login.mjs";

function fakeDb(row) {
  return {
    async query(sql, params) {
      assert.match(sql, /FROM users/);
      assert.equal(params[0].includes("+919876543210"), true);
      return { rows: row ? [row] : [] };
    },
  };
}

test("active platform admin lookup rejects disabled and tenant-bound rows", async () => {
  const active = {
    id: "admin-1",
    tenantId: null,
    role: "admin",
    isActive: true,
  };
  assert.equal(
    (await findActivePlatformAdminByPhone(fakeDb(active), "+919876543210")).id,
    "admin-1",
  );

  assert.equal(
    await findActivePlatformAdminByPhone(
      fakeDb({ ...active, isActive: false }),
      "+919876543210",
    ),
    null,
  );
  assert.equal(
    await findActivePlatformAdminByPhone(
      fakeDb({ ...active, tenantId: "tenant-1" }),
      "+919876543210",
    ),
    null,
  );
});

test("login lookup returns only active tenantless admin details", async () => {
  const active = {
    id: "admin-1",
    tenantId: null,
    role: "admin",
    isActive: true,
    email: "admin@example.test",
    name: "Platform Admin",
    phone: "+919876543210",
    platformPermissions: ["stores"],
  };

  assert.deepEqual(
    await findPlatformAdminLoginUserByPhone(fakeDb(active), "+919876543210"),
    active,
  );
  assert.equal(
    await findPlatformAdminLoginUserByPhone(
      fakeDb({ ...active, isActive: false }),
      "+919876543210",
    ),
    null,
  );
});
