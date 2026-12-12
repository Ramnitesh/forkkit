import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { getPlatformActionPermissions } from "../lib/platform-action-permissions.mjs";

const platformRouteSource = await readFile(
  new URL("../app/api/(private)/platform/route.js", import.meta.url),
  "utf8",
);

test("platform actions map to their server permission sections", () => {
  assert.equal(getPlatformActionPermissions("set-tenant-feature"), "features");
  assert.equal(
    getPlatformActionPermissions("review-feature-request"),
    "feature_requests",
  );
  assert.equal(getPlatformActionPermissions("delete-tenant"), "stores");
});

test("shared platform data actions accept only their owning sections", () => {
  assert.deepEqual(getPlatformActionPermissions("tenants"), [
    "stores",
    "bulk_data",
    "whatsapp",
  ]);
  assert.deepEqual(getPlatformActionPermissions("users"), ["users", "whatsapp"]);
});

test("unknown platform actions fail closed while session verification remains available", () => {
  assert.equal(getPlatformActionPermissions("me"), null);
  assert.equal(getPlatformActionPermissions("unmapped-action"), undefined);
});

test("every dispatcher action has an explicit permission mapping", () => {
  const actions = [
    ...platformRouteSource.matchAll(/action\s*===\s*["']([^"']+)["']/g),
  ].map((match) => match[1]);

  assert.ok(actions.length > 0);
  for (const action of actions) {
    assert.notEqual(
      getPlatformActionPermissions(action),
      undefined,
      `Missing platform permission mapping for action "${action}"`,
    );
  }
});
