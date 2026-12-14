/*
 * Lets Node import API route files the way Next does: `@/` aliases from
 * jsconfig.json and imports without a file extension. Tests only.
 */
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = new URL("../../", import.meta.url);

function withExtension(url) {
  const path = fileURLToPath(url);
  const found = ["", ".js", ".mjs", ".jsx", "/index.js"]
    .map((ending) => path + ending)
    .find((file) => existsSync(file) && statSync(file).isFile());
  return found ? pathToFileURL(found).href : null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = null;
    if (specifier.startsWith("@/api/")) {
      target = new URL(`app/api/${specifier.slice(6)}`, root);
    } else if (specifier.startsWith("@/")) {
      target = new URL(specifier.slice(2), root);
    } else if (specifier.startsWith(".") && context.parentURL?.startsWith(root.href) && !context.parentURL.includes("/node_modules/")) {
      target = new URL(specifier, context.parentURL);
    } else if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    const url = target && withExtension(target);
    return url ? { url, shortCircuit: true } : nextResolve(specifier, context);
  },
});
