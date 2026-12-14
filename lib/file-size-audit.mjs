import fs from "node:fs";
import path from "node:path";

export const HARD_LIMIT_LINES = 1000;
export const WARNING_LIMIT_LINES = 800;

const SOURCE_ROOTS = ["app", "lib", "components", "hooks", "types"];
const SOURCE_EXTENSIONS = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs"]);
const EXCLUDED_PARTS = new Set([
  "node_modules",
  ".next",
  "migrations",
  "vendor",
  "generated",
]);

export function countFileLines(filePath) {
  const content = fs.readFileSync(filePath, "utf8");
  if (!content) return 0;
  const lines = content.split(/\r\n|\n|\r/);
  if (lines.at(-1) === "") lines.pop();
  return lines.length;
}

export function findSourceFiles(rootDir) {
  const files = [];

  function walk(directory) {
    if (!fs.existsSync(directory)) return;

    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!EXCLUDED_PARTS.has(entry.name)) walk(fullPath);
        continue;
      }

      if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
        files.push(fullPath);
      }
    }
  }

  for (const root of SOURCE_ROOTS) {
    walk(path.join(rootDir, root));
  }

  return files;
}

export function auditFileSizes(rootDir) {
  const files = findSourceFiles(rootDir);
  const hard = [];
  const warning = [];

  for (const filePath of files) {
    const lines = countFileLines(filePath);
    const relative = path.relative(rootDir, filePath).replace(/\\/g, "/");

    if (lines > HARD_LIMIT_LINES) {
      hard.push({ file: relative, lines });
    } else if (lines > WARNING_LIMIT_LINES) {
      warning.push({ file: relative, lines });
    }
  }

  hard.sort((left, right) => right.lines - left.lines || left.file.localeCompare(right.file));
  warning.sort((left, right) => right.lines - left.lines || left.file.localeCompare(right.file));

  return {
    scanned: files.length,
    hard,
    warning,
  };
}

/* Files over the limit that may not grow. A file is a problem when it is over
   the limit and either new or larger than the size recorded in the baseline. */
export function findGrowth(hard, baseline) {
  return hard.filter(({ file, lines }) => !(lines <= baseline[file]));
}
