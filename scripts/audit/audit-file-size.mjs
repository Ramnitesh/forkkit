#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  auditFileSizes,
  findGrowth,
  HARD_LIMIT_LINES,
  WARNING_LIMIT_LINES,
} from "../../lib/core/file-size-audit.mjs";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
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

const baselinePath = path.join(rootDir, "scripts", "audit", "file-size-baseline.json");

if (process.argv.includes("--update-baseline")) {
  const baseline = Object.fromEntries(
    result.hard.map(({ file, lines }) => [file, lines]).sort(),
  );
  fs.writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`\nBaseline written: ${result.hard.length} files.`);
} else if (failOnLimit) {
  const baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8"));
  const grown = findGrowth(result.hard, baseline);
  if (grown.length) {
    console.error(
      `\nOver ${HARD_LIMIT_LINES} lines and new or larger than the baseline:`,
    );
    for (const { file, lines } of grown) {
      console.error(`  ${file}: ${baseline[file] ?? "new"} -> ${lines}`);
    }
    console.error("Move the new code into its own module.");
    process.exitCode = 1;
  }
}
