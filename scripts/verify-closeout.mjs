#!/usr/bin/env node

import { spawn } from "node:child_process";

const checks = [
  {
    name: "unit-tests",
    command: process.execPath,
    args: [
      "--test",
      "tests/transaction.test.mjs",
      "tests/phone-signup-persistence.test.mjs",
      "tests/auth.test.mjs",
      "tests/password.test.mjs",
      "tests/platform-auth.test.mjs",
      "tests/auth-audience.test.mjs",
      "tests/platform-action-permissions.test.mjs",
      "tests/platform-session.test.mjs",
      "tests/rate-limit.test.mjs",
      "tests/cors.test.mjs",
      "tests/migration-runner.test.mjs",
      "tests/api-validation.test.mjs",
      "tests/platform-login-service.test.mjs",
      "tests/checkout-domain.test.mjs",
      "tests/abortable-request.test.mjs",
      "tests/file-size-audit.test.mjs",
      "tests/dependency-audit.test.mjs",
      "tests/runtime-metrics.test.mjs",
      "tests/deployment-info.test.mjs",
      "tests/request-context.test.mjs",
      "tests/business-login-boundary.test.mjs",
    ],
  },
  {
    name: "api-inventory",
    command: process.execPath,
    args: ["scripts/inventory-api-routes.mjs"],
  },
  {
    name: "file-size-audit",
    command: process.execPath,
    args: ["scripts/audit-file-size.mjs"],
  },
  {
    name: "dependency-audit",
    command: process.execPath,
    args: ["scripts/audit-dependencies.mjs"],
  },
];

function run(check) {
  return new Promise((resolve) => {
    const child = spawn(check.command, check.args, {
      stdio: "inherit",
      shell: false,
    });

    child.on("error", (error) => {
      console.error(`${check.name}: failed to start: ${error.message}`);
      resolve(false);
    });
    child.on("exit", (code) => {
      resolve(code === 0);
    });
  });
}

async function main() {
  console.log("Indocia local closeout verification");
  console.log("No live database, OTP, payment, seed, or migration operations are run.\n");

  let passed = 0;

  for (const check of checks) {
    console.log(`\n[${check.name}]`);
    if (await run(check)) {
      passed += 1;
    }
  }

  console.log(`\nCloseout checks passed: ${passed}/${checks.length}`);

  if (passed !== checks.length) {
    process.exitCode = 1;
  }
}

await main();
