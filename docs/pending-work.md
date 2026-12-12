# Pending work

The one list of open work. Remove an entry when it lands. The other documents in
`docs/` are plans and audit snapshots; where they disagree with this page, trust
this page and check the code.

Last checked against the code: 12 Dec 2026. Nothing here was checked against a
live database or an external provider.

## Progress

5 of 16 items done, 4 partly done, 7 open (12 Dec 2026).

| # | Item | Status |
| --- | --- | --- |
| 1 | Migrations applied on the live database | Open, needs database access |
| 2 | Request limits on public actions | **Done** |
| 3 | Move schema changes out of `ensureSchema()` | Partly: growth is blocked |
| 4 | Database-backed tests | **Done** (4 bugs found and fixed) |
| 5 | Startup settings check | **Done** |
| 6 | Meaning of an empty permission list | Open, needs a decision |
| 7 | Rule checks in `npm test` | **Done** |
| 8 | Linter | **Done** |
| 9 | Split large files | Partly: growth is blocked |
| 10 | Tokens out of `localStorage` | Open |
| 11 | Request validation | Open |
| 12 | Browser end-to-end tests | Open |
| 13 | Performance baselines | Partly: slow queries logged; baselines need live data |
| 14 | Background jobs | Open |
| 15 | Error tracking and data retention | Partly: slow-query log only |
| 16 | Unbuilt module ideas | Open |

## Known bugs

Deferred until Cashfree is integrated (12 Dec 2026):

- **The payment webhook would refuse Cashfree's real calls.** Cashfree documents a
  base64 signature of timestamp plus body in `x-webhook-signature`; the route
  expects a hex signature of the body alone. One test is marked `todo` in
  `tests/integration/security.test.mjs`.
- **With `CASHFREE_WEBHOOK_SECRET` unset, unsigned calls are accepted**, so anyone
  who knows a payment reference can mark that order paid. Refusing them needs the
  signature fixed first, since it changes what the endpoint accepts.

Found by reading checkout:

- **Storefront orders placed before 12 Dec 2026 do not return stock** when
  cancelled: what they took was not recorded. Correct those counts by hand.
- **Deleting an open storefront order does not return its stock.** Cancel it first.

Found by the linter, marked with a `biome-ignore` comment:

- **Platform subscription actions call functions that do not exist**
  (`app/api/(private)/platform/route.js`): `setStorefrontProActivation`,
  `createFreeSubscription`, `getSubscriptionPlan`, `getTenantSubscription` and
  `changeTenantSubscription`. Listing a tenant's features can reach the first for
  tenants without a Storefront Pro row. Decide whether to restore or delete them.

## Must do

1. **Apply migrations on the live database and verify.** Platform login fails
   closed without `0002`; `0003` provides the cross-instance request limits. Check
   with `node scripts/migrate.mjs status` (see the
   [deploy runbook](deployment/deploy-runbook.md)).
3. **Move schema changes to migrations.** `lib/mongodb.js` can no longer grow, so
   new changes go in `migrations/`. Still open: a baseline migration, then
   removing the runtime calls (after item 1).
6. **Decide what an empty platform permission list means.** It currently grants
   full access (`lib/platform-permissions.js`).

## Should do

9. **Split large files.** 44 are over 1,000 lines. CI fails if one grows or a new
   one appears (`scripts/file-size-baseline.json`; after a split, run
   `node scripts/audit-file-size.mjs --update-baseline`).
10. **Move business, customer and partner tokens out of `localStorage`.**
11. **Request validation.** Only the platform login routes use
    `parseJsonRequest()` with a schema.
12. **Browser end-to-end tests** for login, cart, checkout, orders and booking.
13. **Performance baselines** (query plans, route p95, Core Web Vitals) before any
    index or caching work. Start from the `[slow-query]` log.

## Later

14. **Background jobs** for push and WhatsApp messages, then invoices, analytics
    and payouts.
15. Error tracking and data retention rules.
16. Module ideas not yet built: emailed invoices, server-side invoice PDFs,
    monthly coupon payout caps, email-match fraud checks.

## Done since the audit

- Node test runner, CI (checks and production build), and a Claude Code Stop hook
  that runs lint and tests.
- Signup and seed transactions use a dedicated client.
- Production requires `JWT_SECRET` and a database URL, and warns about
  half-configured integrations. JWT and password-hash validation hardened.
- Platform admin has its own login, audience, HttpOnly cookie, action
  permissions and session revocation (in code; see item 1).
- Request limits on OTP request and verification, signup, checkout and booking
  (`lib/public-rate-limit.mjs`). Business and partner login lock after wrong PINs.
- Exact CORS allowlist, frame denial, request IDs, database health check.
- Versioned migration runner and three migrations.
- Database tests (`npm run test:integration`), run in CI.
- Lint for bug-level rules (`npm run lint`), and a file-size check that blocks
  growth.
- A wallet balance and its ledger entry are saved in one transaction, as are a
  coupon bonus and its wallet credit.
- Stock is deducted and restored once per order, with stock and movement saved
  together.
- Slow-query log (`lib/db-pool.mjs`); spreadsheet, PDF-capture, image-export and
  QR libraries load when used.
- Security tests for tokens, permissions, cross-store access and the webhook.
- Checkout and booking save the charge and the order in one transaction, so a
  failure leaves nothing charged and no slot held.
- Two orders for the last item in stock can no longer both be accepted.
- Cancelling a storefront order returns its product stock, and reopening takes it
  again.
- Deploy runbook, API error list and `app/api/CLAUDE.md`.
- Camera barcode scanning on the products page works from `hooks/use-barcode-camera.js`
  again (not yet tried on a real camera).
- Demo seed is opt-in and no longer runs after build.
- One lockfile (`package-lock.json`). No relative import cycles.
- Per-outlet filtering on the orders and products pages.

## Practices to adopt from jalkhata

`jalkhata-monorepo` has used Claude Code for longer. Beyond the Stop hook and
this list:

- **Folder `CLAUDE.md` files** recording business rules that must not break.
  `app/api/` has one; `components/pos/` and the storefront do not.
- **One short document per feature**: what the page is for, decisions taken and a
  "Don't" section, updated in the same change as the code.
- **Platform-specific deploy steps** in the
  [runbook](deployment/deploy-runbook.md), once the host is recorded.
- **Lint before commit**, (lint already runs in the Stop hook and CI).
- **A message queue written in the same transaction** as the order or payment,
  sent by a worker, as a model for item 14. A long-running worker needs a
  persistent server, so confirm where Indocia runs first.
- **A launch checklist** of manual checks (real payment, each message template,
  restore from backup). jalkhata's also lists a GST tax invoice for plan
  payments; whether Indocia issues one has not been checked.
