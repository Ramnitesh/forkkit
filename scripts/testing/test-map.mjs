// Prints which tests import which source file: `npm run test:map [-- <part of a path>]`.
// Built from the imports each time, so it can't go out of date. It sees direct
// imports and `new URL(...)` file reads only; browser tests are in tests/README.md.
import { globSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const reference = /(?:\bfrom\s+|\bimport\(\s*|\bnew URL\(\s*)["'](\.\.?\/[^"']+)["']/g;
const filter = process.argv[2] ?? "";
const covered = new Map();

for (const test of globSync("tests/{unit,integration}/**/*.test.mjs", { cwd: root }).sort()) {
  for (const [, specifier] of readFileSync(path.join(root, test), "utf8").matchAll(reference)) {
    const target = path.join(path.dirname(test), specifier);
    if (target.startsWith("tests") || !statSync(path.join(root, target), { throwIfNoEntry: false })?.isFile()) continue;
    if (!covered.has(target)) covered.set(target, new Set());
    covered.get(target).add(test);
  }
}

const matches = [...covered.keys()].filter((file) => file.includes(filter)).sort();
for (const file of matches) {
  console.log(`${file}\n${[...covered.get(file)].map((test) => `    ${test}`).join("\n")}`);
}
if (!matches.length) console.log(`No test imports a file matching "${filter}".`);
