import test from "node:test";
import assert from "node:assert/strict";

import {
  BUSINESS_TOKEN_AUDIENCE,
  PLATFORM_TOKEN_AUDIENCE,
  isBusinessApiToken,
  isPlatformToken,
} from "../../../../lib/auth/auth-audience.mjs";
import { canLogin, isPlatformAdmin } from "../../../../lib/auth/permissions.js";

test("business APIs accept business sessions and legacy tenant sessions", () => {
  assert.equal(
    isBusinessApiToken({
      aud: BUSINESS_TOKEN_AUDIENCE,
      tenantId: "tenant-1",
      role: "owner",
    }),
    true,
  );
  assert.equal(
    isBusinessApiToken({ tenantId: "tenant-1", role: "owner" }),
    true,
  );
});

test("platform sessions cannot authenticate to business APIs", () => {
  const token = {
    aud: PLATFORM_TOKEN_AUDIENCE,
    tenantId: null,
    role: "admin",
  };

  assert.equal(isBusinessApiToken(token), false);
  assert.equal(isPlatformToken(token), true);
  assert.equal(
    isBusinessApiToken({
      aud: BUSINESS_TOKEN_AUDIENCE,
      tenantId: "tenant-1",
      role: "admin",
    }),
    false,
  );
});

test("business APIs reject customer, partner, and unknown audiences", () => {
  assert.equal(
    isBusinessApiToken({
      aud: BUSINESS_TOKEN_AUDIENCE,
      tenantId: "tenant-1",
      role: "customer",
    }),
    false,
  );
  assert.equal(
    isBusinessApiToken({
      aud: "other",
      tenantId: "tenant-1",
      role: "owner",
    }),
    false,
  );
  assert.equal(isBusinessApiToken(null), false);
});

test("platform admins use the dedicated login instead of business login", () => {
  const platformAdmin = { role: "admin", tenantId: null };

  assert.equal(isPlatformAdmin(platformAdmin), true);
  assert.equal(canLogin(platformAdmin), false);
  assert.equal(canLogin({ role: "owner", tenantId: "tenant-1" }), true);
});
