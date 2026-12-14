import assert from "node:assert/strict";
import test from "node:test";

import { checkStartupConfig } from "../../../../lib/core/startup-config.mjs";

const db = { DATABASE_URL: "postgres://example" };

test("a missing database URL is fatal", () => {
  assert.throws(() => checkStartupConfig({}), /DATABASE_URL/);
  assert.deepEqual(checkStartupConfig({ POSTGRES_URL: "postgres://example" }), []);
});

test("unused integrations are silent, half-configured ones warn", () => {
  assert.deepEqual(checkStartupConfig(db), []);
  const warnings = checkStartupConfig({ ...db, CASHFREE_CLIENT_ID: "id" });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /CASHFREE_CLIENT_SECRET/);
});
