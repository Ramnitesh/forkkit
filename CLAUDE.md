# Indocia (forkkit)

Multi-tenant commerce SaaS for local businesses: storefronts, orders, POS, bookings, memberships, partner program, platform admin.
Next.js App Router (JavaScript, not TypeScript, except `middleware.ts`), Tailwind + shadcn/ui (Radix), Node 22.23.2, npm.

## Stack facts that trip people up
- **Database is PostgreSQL via `pg`**, despite the file name: `lib/core/mongodb.js` exports `getDb()` (a pg Pool). Use parameterized `db.query(sql, params)`; columns are camelCase and must be double-quoted (`"tenantId"`).
- Supabase is used for auth/OTP only (`lib/core/supabase*.js`, `lib/platform/platform-supabase.js`), not as the main DB.
- Every tenant query must be scoped by `"tenantId"`; outlet-scoped data uses `"outletId"` (NULL = shared across outlets).
- Imports use aliases from `jsconfig.json`: `@/lib/*`, `@/components/*`, `@/api/*` (= `app/api/*`).
- `.mjs` files in `lib/` run under bare Node (tests/scripts): keep explicit `.js`/`.mjs` extensions in their imports.

## Layout
- `app/(marketing)/`: public SEO/landing pages: `(industries)/`, `(features)/`, `(directory)/` (stores, products, search); pricing, blog, legal, signup. Bracketed folders don't change the URL
- `app/t/[slug]/`: tenant storefronts (subdomain → `/t/<slug>` rewrite in `middleware.ts`)
- `app/business/`: merchant dashboard · `app/platform/`: platform admin · `app/partner/`: partner portal
- `app/api/(public)/`: unauthenticated APIs · `app/api/(private)/{business,customer,partner,platform}/`: authenticated APIs
- `app/api/_lib/`: route helpers: `helpers.js` (`json`, `err`, `parseJsonRequest`, `buildUpdate`), `auth.js` (`requireAuth`, `requirePermission`, `requireModule`), `customer-auth.js`, `partner-auth.js`, `tenant-guard.js`
- `lib/`: domain logic, one folder per area. New files go in the matching folder, never loose in `lib/` (only `utils.js` sits there, for shadcn):
  `core/` (database, rate limits, errors, config, time) · `auth/` · `business/` (merchant setup, outlets, customers) · `orders/` · `bookings/` · `catalog/` (products) · `growth/` (coupons, membership, wallet, features) · `payments/` · `partner/` · `platform/` · `storefront/` · `marketing/` (SEO, landing) · `messaging/` · `printing/` · `seed/` · `pos/` · `signup/`
- `components/ui/`: shadcn primitives, reuse before writing new ones · `components/<area>/<feature>/`: feature components (`common/` for app-wide ones). Put a new file in a feature folder, not loose in the area
- **List and form screens (business, platform, partner) use the standard pieces in `components/common/`:** `DataList` (table, the table when the list has room, compact rows when it is narrow - decided by the list's own width via `useFitLayout`, not by device, loading, empty, pagination; `useClientPagination` for lists already loaded), `SearchInput`, `FilterPanel`, `FilterChips`, `SelectField`, `FormField`, `PageHeader` (platform and partner), `StatCard`, `StatusBadge`, `EmptyState`, `ErrorAlert`. Dialogs: `components/ui/modal.jsx`. Messages: `toast` from `sonner`. Use theme colours (`text-foreground`, `border-border`), not `slate-*`; on a plain background use `text-success`/`text-danger` (the `-foreground` colours are white there)
- `migrations/`: SQL up/down files, run with `npm run migrate` · `scripts/`: `checks/` (rule checks run by tests), `verify/`, `data/` (backfills, repairs), `audit/`, `testing/`
- `tests/`: `unit/` mirrors the source tree, `integration/<feature>/`, `e2e/` (see `tests/README.md`)

## API route pattern
```js
import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireAuth, requirePermission } from "@/api/_lib/auth";

export async function GET(request) {
  const { user, error } = await requireAuth(request);
  if (error) return error;
  const { rows } = await getDb().query(`SELECT ... WHERE "tenantId" = $1`, [user.tenantId]);
  return json({ rows });
}
```
Validate bodies with `parseJsonRequest(request, schema)` (zod). Business, platform and partner auth are separate audiences: never mix their tokens or helpers.

## Commands
- `npm run dev`: dev server on :3000
- `node --test tests/unit/<source path>.test.mjs`: run ONE test file (prefer this over the full suite) · `npm run test:map -- <name>`: which tests cover a file
- `npm test`: all unit tests (`tests/unit/`) · `npm run verify:closeout`: what CI runs (tests + audits) · `npm run build`: production build
- `npm run lint`: Biome, bug-level rules only (no formatting) · `npm run test:integration`: needs `TEST_DATABASE_URL` pointing at a disposable database
- `npm run test:e2e`: browser tests in `tests/e2e/`; builds its own copy and database (`docs/testing/testing-strategy.md`)
- A Stop hook (`.claude/hooks/stop-check.sh`) runs lint and the unit tests when code has uncommitted changes
- `npm run migrate`: apply SQL migrations · `npm run audit:file-size`: file-size report (warn 800, hard limit 1000 lines)

## Rules
- CI fails if a file over 1000 lines grows. Don't add new code to files already over 1000 lines (e.g. `lib/core/mongodb.js`); put new logic in a new module and import it. Use the `split-large-file` skill only when asked to split.
- Before reading a large file, grep for the symbol and read only that range (`Read` with offset/limit).
- Schema changes go in a new `migrations/NNNN_*.up.sql` + `.down.sql` pair.
- Never read or print `.env`; use `.env.example` for variable names.
- Don't commit unless asked. Feature branches → PR to `main`.

## Docs (read only when relevant)
`docs/README.md` is the index; `docs/pending-work.md` is the one list of open work (remove an entry when it lands). Key pages: `docs/architecture/architecture-decisions.md`, `docs/backend/api-architecture.md`, `docs/backend/database-architecture.md`, `docs/security/security-best-practices.md`, `docs/testing/testing-strategy.md`.

## Working efficiently (token budget)
- Use `/clear` between unrelated tasks and `/compact` when context passes about 60%.
- Use the Explore subagent for broad codebase searches; keep the main context for edits.
- Use Plan mode for multi-file changes.
