#!/usr/bin/env node

import { spawn } from "node:child_process";

const checks = [
  {
    name: "unit-tests",
    command: process.execPath,
    args: ["--test", "tests/unit/**/*.test.mjs"],
  },
  {
    name: "lint",
    command: process.execPath,
    args: ["node_modules/@biomejs/biome/bin/biome", "lint"],
  },
  {
    name: "api-inventory",
    command: process.execPath,
    args: ["scripts/audit/inventory-api-routes.mjs"],
  },
  {
    name: "file-size-audit",
    command: process.execPath,
    args: ["scripts/audit/audit-file-size.mjs", "--fail"],
  },
  {
    name: "dependency-audit",
    command: process.execPath,
    args: ["scripts/audit/audit-dependencies.mjs"],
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
