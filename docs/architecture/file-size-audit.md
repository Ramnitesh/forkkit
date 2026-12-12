# File-Size Audit

## Purpose

Identify ordinary application source files that exceed the mandatory 1,000-line
limit and assign bounded, responsibility-based splitting recommendations.

## Scope

Audited `app/`, `lib/`, `components/`, `hooks/`, and `types/`. Package lockfiles,
generated `.next/` output, dependencies, migration SQL, vendor files, and
framework-generated files are exceptions.

## Findings

The verified full list of 37 files exceeding 1,000 lines is maintained in the
main improvement plan. The count was rechecked across 565 application source
files in `app/`, `lib/`, `components/`, `hooks/`, and `types/`.

All 37 files exceed the hard limit and must be split by responsibility. The
exact counts and proposed split areas are in
[Application Improvement Plan](../application-improvement-plan.md#12-strict-file-size-finding).
The live count can be regenerated with `npm run audit:file-size`.

## Priority

1. `lib/mongodb.js`
2. `app/business/orders/page.js`
3. `app/api/(private)/platform/route.js`
4. `app/api/(private)/business/orders/[id]/route.js`
5. `app/business/products/page.js`
6. `app/business/features/page.js`
7. `app/business/settings/page.js`
8. Checkout and POS surfaces

## Splitting Rules

- Split by responsibility, not merely by line count.
- Preserve exports and API behavior during extraction.
- Keep shared primitives independent of specific pages.
- Add tests before moving business logic.
- Re-run dependency and circular-import checks after every extraction.

## Enforcement

`npm run audit:file-size` reports:

- Files above 1,000 lines
- Files above 800 lines
- File responsibility and migration status
- Verification status

- `npm run audit:file-size -- --fail` exits non-zero for files above 1,000 lines.
- New CI should report the existing violation list first, then enable `--fail`
  once the baseline has been split or adopted into a reviewed exception process.
