#!/usr/bin/env node

import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  auditFileSizes,
  HARD_LIMIT_LINES,
  WARNING_LIMIT_LINES,
} from "../lib/file-size-audit.mjs";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const failOnLimit = process.argv.includes("--fail");
const result = auditFileSizes(rootDir);

console.log(
  `Scanned ${result.scanned} source files; hard limit is ${HARD_LIMIT_LINES}, warning limit is ${WARNING_LIMIT_LINES}.`,
);

if (result.hard.length) {
  console.log(`\nHard-limit violations (> ${HARD_LIMIT_LINES} lines):`);
  for (const item of result.hard) {
    console.log(`  ${item.lines}\t${item.file}`);
  }
}

if (result.warning.length) {
  console.log(`\nWarning-level files (> ${WARNING_LIMIT_LINES} lines):`);
  for (const item of result.warning) {
    console.log(`  ${item.lines}\t${item.file}`);
  }
}

if (!result.hard.length && !result.warning.length) {
  console.log("No file-size violations found.");
}

if (failOnLimit && result.hard.length) {
  process.exitCode = 1;
}
