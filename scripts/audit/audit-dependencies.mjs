#!/usr/bin/env node

import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  auditPackageUsage,
  findCircularImports,
  walkSourceFiles,
} from "../../lib/core/dependency-audit.mjs";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const packageAudit = auditPackageUsage(rootDir);
const cycles = findCircularImports(rootDir);

console.log(
  `Scanned ${walkSourceFiles(rootDir).length} source files for dependencies.`,
);
console.log(`Lockfiles present: ${packageAudit.lockfiles.join(", ") || "none"}`);
console.log(`Manifest dependencies with source references: ${packageAudit.used.length}`);
console.log(
  `Manifest dependencies with no source reference: ${packageAudit.unused.join(", ") || "none"}`,
);
console.log(`Relative import cycles: ${cycles.length}`);

for (const cycle of cycles) {
  console.log(`  ${cycle.join(" -> ")}`);
}

if (process.argv.includes("--fail-cycles") && cycles.length) {
  process.exitCode = 1;
}
