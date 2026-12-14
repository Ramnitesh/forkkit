import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  auditPackageUsage,
  extractImportSpecifiers,
  findCircularImports,
  walkSourceFiles,
} from "../../../../lib/core/dependency-audit.mjs";

test("import extraction covers static, dynamic, and require imports", () => {
  const source = `
    import React from "react";
    import { helper } from "./helper.js";
    const z = await import("zod");
    const fs = require("node:fs");
  `;

  assert.deepEqual(
    extractImportSpecifiers(source).sort(),
    ["./helper.js", "node:fs", "react", "zod"],
  );
});

test("package audit reports lockfiles and package usage", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "indocia-deps-"));

  fs.mkdirSync(path.join(root, "lib"));
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      dependencies: {
        zod: "^1.0.0",
        unused: "^1.0.0",
      },
    }),
  );
  fs.writeFileSync(
    path.join(root, "lib", "index.js"),
    'import { z } from "zod";\n',
  );
  fs.writeFileSync(path.join(root, "yarn.lock"), "");

  const result = auditPackageUsage(root);

  assert.deepEqual(result.used, ["zod"]);
  assert.deepEqual(result.unused, ["unused"]);
  assert.deepEqual(result.lockfiles, ["yarn.lock"]);

  fs.rmSync(root, { recursive: true, force: true });
});

test("circular import detector reports a relative cycle", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "indocia-cycle-"));

  fs.mkdirSync(path.join(root, "lib"));
  fs.writeFileSync(
    path.join(root, "lib", "a.js"),
    'import "./b.js";\n',
  );
  fs.writeFileSync(
    path.join(root, "lib", "b.js"),
    'import "./a.js";\n',
  );

  assert.equal(walkSourceFiles(root).length, 2);
  assert.ok(
    findCircularImports(root).some((cycle) =>
      cycle.includes("lib/a.js") &&
      cycle.includes("lib/b.js"),
    ),
  );

  fs.rmSync(root, { recursive: true, force: true });
});
