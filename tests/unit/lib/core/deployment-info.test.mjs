import assert from "node:assert/strict";
import test from "node:test";

import { getDeploymentInfo } from "../../../../lib/core/deployment-info.mjs";

test("deployment info uses provider-neutral release metadata", () => {
  assert.deepEqual(
    getDeploymentInfo({
      NODE_ENV: "production",
      RELEASE_ID: "release-2026-12-12",
      GIT_SHA: "abcdef123456",
    }),
    {
      environment: "production",
      release: "release-2026-12-12",
      sha: "abcdef123456",
    },
  );
});

test("deployment info trims provider commit identifiers", () => {
  const sha = `a${"b".repeat(80)}`;
  assert.equal(
    getDeploymentInfo({ VERCEL_GIT_COMMIT_SHA: sha }).sha.length,
    64,
  );
});

test("deployment info returns null placeholders instead of secrets", () => {
  assert.deepEqual(
    getDeploymentInfo({
      DATABASE_URL: "postgres://secret",
      JWT_SECRET: "secret",
    }),
    {
      environment: "development",
      release: null,
      sha: null,
    },
  );
});
