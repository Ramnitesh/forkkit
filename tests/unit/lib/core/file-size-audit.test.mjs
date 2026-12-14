import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  auditFileSizes,
  countFileLines,
  findGrowth,
  findSourceFiles,
} from "../../../../lib/core/file-size-audit.mjs";

test("file-size audit distinguishes hard and warning thresholds", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "indocia-size-"));

  fs.mkdirSync(path.join(root, "lib"));
  fs.mkdirSync(path.join(root, "app"));

  fs.writeFileSync(
    path.join(root, "lib", "warning.js"),
    Array.from({ length: 801 }, (_, index) => `line${index}`).join("\n"),
  );
  fs.writeFileSync(
    path.join(root, "lib", "hard.js"),
    Array.from({ length: 1001 }, (_, index) => `line${index}`).join("\n"),
  );
  fs.writeFileSync(
    path.join(root, "app", "normal.js"),
    "export const value = true;\n",
  );

  const result = auditFileSizes(root);

  assert.equal(result.scanned, 3);
  assert.deepEqual(result.hard, [{ file: "lib/hard.js", lines: 1001 }]);
  assert.deepEqual(result.warning, [{ file: "lib/warning.js", lines: 801 }]);

  fs.rmSync(root, { recursive: true, force: true });
});

test("source discovery excludes generated and migration directories", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "indocia-source-"));

  fs.mkdirSync(path.join(root, "app"));
  fs.mkdirSync(path.join(root, "migrations"));
  fs.mkdirSync(path.join(root, ".next"));

  fs.writeFileSync(path.join(root, "app", "page.js"), "one\ntwo\n");
  fs.writeFileSync(path.join(root, "migrations", "migration.sql"), "SQL");
  fs.writeFileSync(path.join(root, ".next", "generated.js"), "generated");

  assert.deepEqual(
    findSourceFiles(root).map((file) => path.basename(file)),
    ["page.js"],
  );
  assert.equal(
    countFileLines(path.join(root, "app", "page.js")),
    2,
  );

  fs.rmSync(root, { recursive: true, force: true });
});

test("only new or grown oversized files fail the baseline check", () => {
  const hard = [
    { file: "same.js", lines: 1200 },
    { file: "shrunk.js", lines: 1100 },
    { file: "grown.js", lines: 1201 },
    { file: "new.js", lines: 1001 },
  ];
  const baseline = { "same.js": 1200, "shrunk.js": 1200, "grown.js": 1200 };

  assert.deepEqual(
    findGrowth(hard, baseline).map((item) => item.file),
    ["grown.js", "new.js"],
  );
});
