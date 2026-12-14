// Runs the database-free rule checks in scripts/ as part of the test suite.
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

const scripts = [
  "check-booking-availability",
  "check-booking-membership",
  "check-coupons",
  "check-order-membership-consent",
];

for (const name of scripts) {
  test(name, () => {
    const path = fileURLToPath(new URL(`../../../scripts/checks/${name}.mjs`, import.meta.url));
    const result = spawnSync(process.execPath, [path], { encoding: "utf8" });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`.slice(-2000));
  });
}
