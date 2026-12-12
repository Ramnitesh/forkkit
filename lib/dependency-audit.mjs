import fs from "node:fs";
import path from "node:path";

const SOURCE_EXTENSIONS = new Set([".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".next",
  "migrations",
  "vendor",
]);

export function walkSourceFiles(rootDir, roots = ["app", "lib", "components", "hooks", "types"]) {
  const files = [];

  function walk(directory) {
    if (!fs.existsSync(directory)) return;

    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!EXCLUDED_DIRS.has(entry.name)) walk(fullPath);
      } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
        files.push(fullPath);
      }
    }
  }

  for (const root of roots) walk(path.join(rootDir, root));
  return files;
}

function normalizeSpecifier(specifier) {
  if (!specifier) return null;
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  if (!specifier.startsWith(".")) return specifier.split("/")[0];
  return null;
}

export function extractImportSpecifiers(source) {
  const specifiers = [];
  const staticPattern =
    /\b(?:import|export)\s+(?:[^"'`]*?\s+from\s*)?["']([^"']+)["']/g;
  const dynamicPattern = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
  const requirePattern = /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g;

  for (const pattern of [staticPattern, dynamicPattern, requirePattern]) {
    let match;
    while ((match = pattern.exec(source))) specifiers.push(match[1]);
  }

  return [...new Set(specifiers)];
}

export function auditPackageUsage(rootDir) {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(rootDir, "package.json"), "utf8"),
  );
  const sourceFiles = walkSourceFiles(rootDir);
  const source = sourceFiles
    .map((file) => fs.readFileSync(file, "utf8"))
    .join("\n");
  const specifiers = extractImportSpecifiers(source);
  const packageNames = new Set(
    specifiers
      .map(normalizeSpecifier)
      .filter(Boolean),
  );

  const dependencies = {
    ...(manifest.dependencies || {}),
    ...(manifest.devDependencies || {}),
  };

  const used = [];
  const unused = [];

  for (const packageName of Object.keys(dependencies).sort()) {
    (packageNames.has(packageName) ? used : unused).push(packageName);
  }

  return {
    used,
    unused,
    lockfiles: ["package-lock.json", "yarn.lock", "pnpm-lock.yaml"]
      .filter((file) => fs.existsSync(path.join(rootDir, file))),
  };
}

function resolveRelativeImport(fromFile, specifier) {
  if (!specifier.startsWith(".")) return null;

  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [
    base,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.js"),
    path.join(base, "index.jsx"),
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];

  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

export function buildImportGraph(rootDir) {
  const files = walkSourceFiles(rootDir);
  const graph = new Map();

  for (const file of files) {
    const relative = path.relative(rootDir, file).replace(/\\/g, "/");
    const source = fs.readFileSync(file, "utf8");
    const imports = [];

    for (const specifier of extractImportSpecifiers(source)) {
      let target = resolveRelativeImport(file, specifier);
      if (!target) continue;
      target = path.relative(rootDir, target).replace(/\\/g, "/");
      imports.push(target);
    }

    graph.set(relative, [...new Set(imports)]);
  }

  return graph;
}

export function findCircularImports(rootDir) {
  const graph = buildImportGraph(rootDir);
  const cycles = [];
  const stack = [];
  const stackSet = new Set();
  const checked = new Set();

  function visit(node) {
    if (stackSet.has(node)) {
      const start = stack.indexOf(node);
      const cycle = [...stack.slice(start), node];
      const canonical = [...cycle].sort().join("|");
      if (!checked.has(canonical)) {
        checked.add(canonical);
        cycles.push(cycle);
      }
      return;
    }

    stack.push(node);
    stackSet.add(node);

    for (const neighbor of graph.get(node) || []) visit(neighbor);

    stackSet.delete(node);
    stack.pop();
  }

  for (const node of graph.keys()) visit(node);
  return cycles;
}
