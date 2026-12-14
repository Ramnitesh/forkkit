---
name: split-large-file
description: Split an oversized source file (over 800–1000 lines, e.g. app/business/orders/page.js or lib/core/mongodb.js) into smaller modules without changing behaviour. Use only when the user asks to split, break up or refactor a large file.
---

# Split a large file

Goal: shrink one oversized file below the hard limit of 1000 lines (`lib/core/file-size-audit.mjs`) with zero behaviour change. Do one file per task or PR.

## 1. Map it without reading it whole
- Run `wc -l <file>` and `npm run audit:file-size` to see the current size and limits.
- Get an outline: `grep -nE '^(export )?(async )?function |^const [A-Za-z]+ = |^export ' <file>`.
- Find callers: `grep -rn "from \"@/<path-without-ext>\"" app components lib`.
- Read only the sections you are about to move (Read with offset/limit).

## 2. Plan the split (show it to the user before editing)
List each new module, what moves into it and the approximate line count. Typical targets:
- **Page files** (`app/**/page.js`): `components/<area>/<feature>/` for UI sections and dialogs, `hooks/` or `components/<area>/<feature>/use-*.js` for state/data hooks, `lib/<domain>-*.js` for pure helpers. Keep `page.js` as a thin composition.
- **`lib/` modules**: split by domain into `lib/<domain>/*.js` or sibling `lib/<domain>-*.js` files. Keep the original file as a re-export barrel so existing imports keep working.
- **API route files**: move query/business logic into `lib/<domain>*.js`; the route keeps auth, validation and the response.

## 3. Move code safely
- Move code verbatim first. Don't rename, restyle or "improve" it in the same step.
- Keep every existing export reachable from the original path (`export { x } from "./new-module.js"`).
- Keep explicit `.js`/`.mjs` extensions in imports reachable from `.mjs` files or `npm run seed`.
- Client components: keep `"use client"` at the top of every new file that uses hooks or browser APIs.
- No new files over 800 lines.

## 4. Verify
- Run `node --test` for related tests in `tests/`, then `npm test`.
- Run `npm run audit:file-size` and confirm the file has dropped below the limit.
- Run `npm run build` for page or component splits, to catch broken imports and client/server boundaries.
- Report the before and after line counts and the list of new files.
