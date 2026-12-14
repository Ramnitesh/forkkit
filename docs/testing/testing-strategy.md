# Testing Strategy

## Existing State

- Production build succeeds.
- Repository has Python API/DB smoke scripts.
- A Node built-in test runner covers transaction helpers, phone-signup
  persistence behavior, JWT structure/expiry/secret configuration, and
  password hash, platform-admin authorization, session audience, and
  platform-action permission validation.
- `npm test` runs every `tests/unit/**/*.test.mjs` file. A Claude Code Stop hook runs the
  same tests, plus lint, when code has uncommitted changes.
- `npm run test:integration` runs `tests/integration/` against a disposable
  PostgreSQL database; CI runs it in its own job. It covers signup rollback,
  sessions, request limits, wallet, coupons, inventory, partner payouts, token
  audiences, staff permissions, cross-store order and product access, and the
  payment webhook, and what checkout and booking charge.
- `npm run test:e2e` builds the app from a copy without `.env` files and runs the
  Playwright tests in `tests/e2e/` against its own database (`forkkit_e2e`,
  dropped afterwards) on ports 3998 and 3997, with sign-in codes answered by
  `scripts/testing/supabase-stub.mjs`. It needs local PostgreSQL (`E2E_POSTGRES` sets a
  different server) and, once, `npx playwright install chromium`. It opens the
  screens, signs in as each audience, places and handles an order, books a table,
  signs up a business, adds a product and takes a partner from application to
  sign-in. Add `-- --serve` to keep the app running for debugging. CI does not
  run it.
- `tests/unit/scripts/rule-checks.test.mjs` runs the database-free `scripts/checks/*.mjs` rule
  checks. Add a new one to its list.
- Not covered: most checkout and booking rules, order status changes, membership, commission
  accrual, most routes' tenant scoping and component tests. In the browser:
  online payments, real push delivery, membership, coupons, wallet and staff
  accounts.

## Required Test Layers

1. Unit tests for pure pricing, status, permissions, formatting, and validation.
2. React/component tests for reusable UI and state behavior.
3. PostgreSQL integration tests for transactions and tenant isolation.
4. API regression tests for existing request/response contracts.
5. Playwright E2E tests for login, catalog, cart, checkout, orders, booking,
   staff, and platform flows.
6. Security tests for cross-tenant access, JWT, webhook, and permissions.
7. Performance tests for heavy lists, concurrent mutations, and catalog loads.

## Minimum Critical Workflows

- Tenant signup and rollback
- Business login and staff permissions
- Customer OTP and account checkout
- Order creation and status transition
- Wallet/points/membership settlement
- Coupon binding/reward/clawback
- Inventory deduction/restoration
- Booking/resource availability
- Payment proof and webhook callback
- Partner commission/payout lifecycle
- Platform-admin dedicated login
- Platform permission enforcement
- Business signup and business login without platform-admin branching

## Live Verification Gate

Live PostgreSQL/API/E2E smoke tests are separate from the safe closeout suite.
They require:

- `ALLOW_LIVE_DATABASE_TESTS=true`
- `TEST_DATABASE_URL` or `DISPOSABLE_DATABASE_URL`
- A known disposable database copy, backup, and restore procedure
- Explicit approval before OTP, payment, webhook, or real seed operations

`npm run verify:live-gate` is fail-closed and executes only `SELECT 1` plus a
read-only check for the migration ledger and required security tables
(`platform_sessions`, `auth_rate_limits`). It does not migrate, seed, send OTP,
or mutate application data.

## CI

GitHub Actions runs safe unit/reporting closeout checks and a production build
on `main`, `develop`, and pull requests. CI uses placeholders only and does not
connect to a live database or invoke OTP, payment, webhook, migration, seed, or
E2E integrations.
