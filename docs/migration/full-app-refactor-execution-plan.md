# Full-Application Refactor Execution Plan

> Progress notes below are a record of each batch. Current status is in
> [Pending work](../pending-work.md).
>
> The approval needed before changing source code was superseded on 12 Dec 2026
> ([ADR-005](../architecture/architecture-decisions.md)). Changes to API contracts
> or database behavior still need approval.

## Purpose

Provide a sequenced, reversible implementation plan for the complete Indocia
application. This plan covers frontend/UI, APIs, domain services, database,
security, performance, testing, dependency boundaries, deployment, and
documentation.

## Scope and Non-Goals

### In scope

- Marketing and tenant signup
- Tenant storefront and customer account
- Business dashboard and POS
- Platform administration
- Partner portal
- Public, private, and webhook API routes
- Domain libraries and integrations
- PostgreSQL schema, data access, and migration process
- Build, test, deployment, logging, and operational practices

### Non-goals

- Rewriting the application into a different framework
- Changing business rules or API contracts as part of structural refactoring
- Removing dependencies without usage and bundle evidence
- Applying database changes without a reviewed migration and rollback plan
- Refactoring a whole surface in one change

## Verified Baseline

- 565 application source files counted across `app/`, `lib/`, `components/`,
  `hooks/`, and `types/` for JS/JSX/TS/TSX.
- 37 of those files exceed 1,000 lines.
- 110 API route handlers and 118 total files under `app/api/`.
- Production `npm run build` succeeded during the audit.
- At audit baseline, no package-level JavaScript test runner or test script was
  found; W0 has since added a scoped `npm test` command using Node's built-in
  test runner.
- No route-level production latency, browser Core Web Vitals, database
  `pg_stat_statements`, or query-plan baselines were available.

These are repository/build observations, not production capacity or performance
measurements.

## Implementation Progress

### Batch W1.1 - Dedicated transaction clients

Status: Transaction helper and phone-signup persistence are implemented and
tested. Signup API response and database integration coverage remains open.

Changed:

- `app/api/(public)/signup/route.js`
- `app/api/(public)/signup/phone/route.js`
- `lib/seed/seed.js`
- `lib/signup/phone-persistence.mjs`
- `tests/phone-signup-persistence.test.mjs`

Each transaction now checks out a dedicated PostgreSQL client, runs its
transactional queries and helper calls on that client, commits or rolls back on
the same client, and releases it in `finally`. API paths and response shapes
were not intentionally changed.

Verification:

- `npm test` passed 6 tests: transaction helper commit/rollback/release and
  phone-signup persistence ordering, rollback, and custom-industry behavior.
- `npx next build` passed and generated 336 static pages. This command avoided
  the `postbuild` seed side effect.
- Earlier `npm run build` and its `postbuild` seed completed successfully.
- The build's `postbuild` seed command completed successfully, exercising the
  seed transaction.
- The new phone-signup tests use a fake pool and verify transaction ordering;
  they do not prove behavior against PostgreSQL. A disposable signup
  integration fixture is not configured.
- Signup success, forced database failure/rollback, duplicate signup, and
  concurrent signup API tests remain pending. A real signup was not issued
  because it would create tenant data and may trigger external integrations.

This batch is not fully closed until signup integration tests cover rollback
and preserve the existing response contract.

### Batch W1.2 - Transaction call-site audit and schema inventory

Status: Source audit and inventory documented.

- Audited `BEGIN`/`COMMIT`/`ROLLBACK` usage across `app/` and `lib/`.
- Remaining transaction blocks use checked-out clients in the production
  `Pool` path. The categories reorder route retains a fallback that uses its
  database adapter directly when `.connect()` is absent; this appears intended
  for adapters/mocks and was not confirmed as a production path.
- No additional confirmed pool-level transaction misuse was identified.
- Added [Schema Inventory](schema-inventory.md) covering the 47 table
  declarations and identified embedded data/schema migrations in
  `lib/core/mongodb.js`.
- No migration runner or schema migration has been applied yet; a live-schema
  diff and existing-database adoption test are prerequisites.

### Phase 1 safety slice - Production JWT secret

Status: Missing-secret fail-fast implemented; remaining security configuration
items are open.

- Added `lib/auth/jwt-secret.mjs` as the shared JWT secret policy.
- Local development retains the existing fallback, but production signing,
  verification, and startup now fail if `JWT_SECRET` is missing.
- Added `instrumentation.js` runtime validation, excluding production build and
  edge startup phases.
- Documented that deployments must provide a private, high-entropy secret in
  `.env.example`.
- Database/payment/push secret validation, CORS allowlisting, and frame policy
  changes remain pending.
- `npm test` passed 9 tests; `npx next build` passed with 336 static pages.
- A production-startup smoke check confirmed missing `JWT_SECRET` fails before
  request handling.

### Auth reliability slice - Malformed password hashes

Status: Implemented and verified.

- Extracted password hashing into `lib/auth/password.mjs`, preserving the existing
  scrypt format and re-exporting through `lib/auth/auth.js`.
- `verifyPassword()` rejects non-string inputs, extra fields, invalid salt/hash
  encodings, and wrong field lengths before invoking constant-time comparison.
- Added valid-password, incorrect-password, malformed-record, and input-type
  tests.
- `npm test` passed 12 tests; `npx next build` passed with 336 static pages.

### Auth reliability slice - JWT validation

Status: Strict validation implemented; cookie-session migration for the
remaining actor types remains open.

- Moved JWT signing and verification to `lib/auth/jwt.mjs`, preserving the existing
  HS256 format and seven-day default expiry for valid application tokens.
- Verification now rejects extra/missing segments, non-canonical base64url,
  unsupported headers, invalid signatures, and missing/invalid `iat` or `exp`.
- Signature comparison uses `timingSafeEqual`; token creation rejects
  non-positive or non-finite expiry values.
- `npm test` passed 15 tests; `npx next build` passed with 336 static pages.
- Business/customer/partner `localStorage` tokens, rotation/revocation, and
  their API cookie support remain a separate cross-layer migration.

### Auth boundary slice - Platform session verification

Status: Active-admin server verification and distinct platform login/session
are implemented; remaining live migration adoption and other actor cookie
migrations remain open.

- The platform layout now calls the protected `/api/platform?action=me`
  endpoint and renders the database-verified user instead of trusting the
  locally stored role.
- The endpoint returns platform permissions and rejects deactivated admins.
- The standalone platform tenant-type API uses the same active-admin check.
- Added unit coverage for active and deactivated platform-admin authorization.
- `npm test` passed 17 tests; `npx next build` passed with 336 static pages.

### Auth boundary slice - Platform/business login separation

Status: Dedicated login, audience enforcement, and protected platform-session
storage are implemented; database-backed integration coverage, revocation, and
other actor-session migrations remain open.

- Added `/platform/login` and `/api/platform/login`; OTP-verified users must be
  active platform administrators with no tenant.
- Platform tokens use an eight-hour `platform` audience. Business signup and
  login tokens use a separate `business` audience.
- Platform-team provisioning now uses the phone-based OTP flow; obsolete PIN
  setup/reset fields are no longer presented or stored for platform admins.
- Platform APIs reject tokens without the platform audience. Business API auth
  rejects platform tokens while continuing to accept legacy tenant-bound
  business tokens during migration.
- Business login rejects platform administrators with a machine-readable
  `platform_login_required` response, and the UI directs them to platform
  login.
- Platform APIs authenticate from the dedicated `indocia-platform-session`
  HttpOnly cookie; login sets it without returning the JWT in JSON, and logout
  expires only that cookie. The cookie is `SameSite=Lax`, `Secure` in
  production, and limited to the platform token's eight-hour expiry.
- Platform OTP verification uses a dedicated non-persistent Supabase client;
  its helper path does not import or initialize the app-wide persistent auth
  client.
- Existing platform localStorage sessions require a fresh login. Business,
  customer, and partner session storage remains unchanged; server-side
  revocation and database-backed login/API tests remain open.
- Added focused audience-validation tests. Database-backed login/API tests and
  browser-flow verification remain open.
- `npm test` passed 21 tests; `npx next build` passed with 338 generated pages.

### Auth boundary slice - Platform action permissions

Status: Server-side section authorization is implemented; database-backed
permission integration tests and empty-permission compatibility policy remain
open.

- Every known action in the shared platform API dispatcher is mapped to a
  platform permission section. Unknown actions are denied rather than
  implicitly authorized.
- The standalone tenant-type API requires the `stores` permission.
- Shared tenant/user lookup actions allow the sections that consume them;
  section authorization is checked against the live admin row.
- Added unit coverage for action mappings and multiple allowed sections.
- `npm test` passed 26 tests; `npx next build` passed with 338 generated pages.
- Existing compatibility semantics remain: a missing or empty permission list
  is treated as full access. Review whether empty lists should instead mean no
  access before changing legacy account behavior.

### Auth boundary slice - Platform HttpOnly cookie session

Status: Implemented and verified by unit tests and a production build; live
database/OTP integration remains open.

- Added a platform-only HttpOnly cookie session. Platform API routes no longer
  accept a bearer token in place of that cookie.
- Login returns no platform JWT in JSON; logout expires only the platform
  cookie and leaves business session storage untouched.
- The browser API helper sends same-origin cookies. Legacy platform localStorage
  keys are cleared, and admins must sign in again.
- Platform OTP verification uses a dedicated Supabase client with persistence,
  auto-refresh, and URL-session detection disabled. Its imports do not
  initialize the app-wide persistent auth client. Business and other actor
  session flows are unchanged.
- The dedicated platform OTP endpoint sends only when the phone matches an
  active, tenantless platform-admin record. Its response remains generic when
  no eligible record exists to avoid exposing account eligibility.
- Platform logout now revokes the `jti` in `platform_sessions`; protected
  platform routes require a matching non-revoked, unexpired session row.
- The `0002_create_platform_sessions` migration is required before live login
  can issue revocable sessions. Existing JWTs without `jti` are denied.
- The `0003_create_auth_rate_limits` migration is required for cross-instance
  PostgreSQL auth limits. Missing tables may fall back locally only for
  compatibility, but live deployments should migrate before traffic.
- Platform login and OTP routes no longer call `ensureSchema()`; migration 0001
  creates the ledger, 0002 creates revocable sessions, and 0003 creates
  cross-instance auth limits before application traffic.
- `npm run verify:live-gate` is read-only and reports migration status plus
  presence of `platform_sessions` and `auth_rate_limits` on a disposable database.
- Database-backed revocation integration and live migration adoption remain
  follow-up work.
- Platform login fails closed with `503/platform_session_unavailable` if the
  session table is missing. Protected platform checks treat a missing session
  table as unauthorized rather than silently treating a JWT as active.
- `npm test` passed all 70 tests; `npx next build` completed and generated 340
  static pages. Updated login/API smoke scripts passed syntax checks but were
  not run against a live database or OTP provider.

### Auth boundary slice - Platform OTP recipient eligibility

Status: OTP recipient filtering is implemented; database-backed delivery
verification remains open.

- Platform login uses a dedicated OTP endpoint. OTP delivery is restricted to
  a phone matching an active, tenantless platform-admin row.
- Ineligible phone numbers receive the same successful API response but no OTP
  is sent; the UI explains that delivery depends on platform-admin eligibility.
- Business, signup, partner, and other OTP request flows remain unchanged.
- Platform OTP and login endpoints now apply fixed-window abuse limits by
  normalized phone and request IP. Responses include `429` and `Retry-After`.
- Platform auth rate limits now use the atomic PostgreSQL
  `auth_rate_limits` table in distributed deployments, with a process-local
  fallback only if the migration table is missing. Database outages and other
  SQL failures fail closed with `503` rather than weakening auth limits.
- API CORS now requires an exact `CORS_ORIGINS` match. Wildcard origins are
  ignored, cross-origin preflight is denied unless allowlisted, and framing is
  denied with `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'`.
- Added a migration foundation: ordered `migrations/*.up.sql` files, checksum
  status, transactional apply, PostgreSQL advisory locking, and
  `npm run migrate -- status|up`. The first migration creates only the
  `schema_migrations` ledger; live schema adoption remains gated.
- `npm test` passed all 35 tests; `npx next build` completed with 340 static
  pages. Live database and SMS-provider behavior was not exercised.

## Workstream Plan

| ID | Workstream | Priority | Risk | Complexity | Dependencies | Benefit | Approval |
| --- | --- | --- | --- | --- | --- | --- | --- |
| W0 | Baseline, ownership, and regression harness | P0 | Medium | Medium | None | Partial: unit/build/closeout established; live E2E and integration baseline remain | Required |
| W1 | Database transaction correctness and migration foundation | P0 | High | High | W0 | Partial: transaction helper, migration ledger/CLI; live adoption and bootstrap removal remain | Required |
| W2 | Authentication, authorization, and platform/business separation | P0 | High | High | W0 | Partial: separation, cookie, permissions, recipient/rate limits; revocation and live integration remain | Required |
| W3 | API validation, service/repository boundaries, and contract inventory | P1 | Medium | High | W0, W1 | Partial: inventory, validation, platform login and checkout boundaries; route-wide repository extraction remains | Required |
| W4 | Frontend feature boundaries and reusable UI/data access | P1 | Medium | High | W0, W3 | Partial: abort hook and identity/domain boundaries; monolith page splitting remains | Required |
| W5 | Database and frontend/backend performance | P1 | Medium | High | W0, W1, telemetry | Partial: health/pool metrics; route p95, SQL plans, Core Web Vitals, and gains remain | Required |
| W6 | Dependency/circular-import and file-size enforcement | P1 | Low/Medium | Medium | W0 | Partial: auditors and zero detected cycles; splitting the files over the hard limit remains (lockfile choice settled: npm) | Required |
| W7 | Deployment, observability, and background processing | P2 | Medium | High | W1, W2, W5 | Partial: health, metadata, seed isolation, request IDs, CI; APM/jobs/production deployment remain | Required |
| W8 | Final compatibility and architecture closeout | P0 | Medium | Medium | W1-W7 | Partial: local closeout and CI; live compatibility/performance/external verification remain | Required |

Approval is required for implementation of each workstream and for changes to
API, database, authentication, payment, or user-visible behavior. Approval of
this plan does not approve unreviewed breaking changes.

## Workstream Details

### W0 - Baseline, ownership, and regression harness

1. Assign an owner to each application surface and API domain.
2. Record current route, request, response, authorization, and data behavior
   for each feature slice.
3. Inventory the 110 API handlers, their callers, domain modules, database
   tables, and external services.
4. Establish portable local/CI test setup; isolate existing remote smoke tests.
5. Capture production build, unit/integration/E2E baseline, route sizes, and
   representative UI screenshots where applicable.
6. Add characterization tests before moving business logic.

Exit criteria:

- Every high-priority workflow has a named owner and contract record.
- Tests run without relying on a developer's personal or preview environment.
- Existing expected behavior is recorded for the slice being changed.

### W1 - Database correctness and migration foundation

1. Correct pool-level transaction use in signup/seed paths with dedicated
   PostgreSQL clients.
2. Add integration tests for rollback and partial failure.
3. Design versioned migrations for fresh and upgraded database states.
4. Inventory `ensureSchema()` data changes, renames, backfills, and indexes.
5. Move migration execution into deployment; remove route-time schema work
   only after migration parity is proved.
6. Review constraints, duplicate protection, tenant foreign keys, and
   idempotency for financial and inventory changes.
7. Baseline high-volume queries before index, column type, JSONB, or retention
   changes.

Exit criteria:

- Fresh and existing database upgrade paths are tested.
- Rollback/recovery is reviewed and documented.
- No runtime migration is removed until all required migration effects are
  proven on representative database snapshots.

### W2 - Authentication and access boundaries

1. Trace business, customer, partner, and platform login/session lifecycles.
2. Separate platform-admin login/API/session from business login and signup. (Implemented; integration tests remain.)
3. Verify server-side platform role and permission checks on every platform
   API. (Action-level checks implemented; integration coverage and empty-list
   policy remain.)
4. Design cookie/token audience, expiry, refresh, logout, and revocation.
   (Separate audiences, expiry, secure platform cookie, logout, and database
   session revocation are implemented; live migration adoption and other actor
   cookie migrations remain.)
5. Add cross-tenant, cross-outlet, staff permission, suspended tenant, and
   platform access tests.
6. Tighten CORS, CSP/frame policy, secret validation, upload limits, and rate
   limits without breaking approved integrations.

Exit criteria:

- Session types are not interchangeable.
- Every protected API access decision is server-enforced.
- Existing login and signup flows remain compatible for unaffected users.
- Migration and rollback for active sessions are tested.

### W3 - Backend API and domain boundaries

Status: Route inventory tooling is implemented; route contract extraction,
service boundaries, and idempotency coverage remain open.

- Generated an inventory of 113 route handlers with actor, exported HTTP
  methods, detected auth helpers, JSON parsing, and runtime `ensureSchema()`
  calls.
- The inventory is reproducible through `npm run inventory:api`.
- It does not infer SQL, response contracts, tenant/outlet scope, or external
  side effects; those require route-level contract records and tests.
- Extracted checkout fulfillment-mode resolution and required mode-detail
  validation into `lib/orders/checkout-domain.mjs`; added checkout contract
  documentation and unit coverage.
- Shared storefront identity resolution now protects both checkout and booking:
  existing phone requires OTP, signed-in phone mismatch fails, and account/JWT
  name fallback remains deterministic.
- `npm test` passed all 42 tests; `npx next build` completed with 340 static
  pages.
- Added a shared Zod-based JSON request parser for the platform OTP and login
  routes. It preserves the existing `400`/`Invalid request body` contract while
  preventing malformed phone/access-token shapes from reaching route logic.
- Added framework-independent validation tests for malformed and missing fields.
- Added a complete platform-admin login cross-layer contract covering UI,
  OTP/login/logout APIs, live `users` authorization, cookie transport,
  rate limits, integrations, compatibility, and remaining database/browser
  integration gates.
- Extracted live platform-admin phone lookup into `lib/platform/platform-login.mjs`.
  OTP and login routes now share the same active tenantless admin eligibility
  predicate while retaining their existing HTTP contracts.
- `npm test` passed all 39 tests; `npx next build` completed with 340 static
  pages.

1. Group APIs by public/private actor and resource.
2. For each handler, document authentication, validation, tenant/outlet scope,
   service calls, SQL, response shape, and side effects.
3. Extract the most complex order, booking, checkout, platform, and signup
   business operations into services by behavior, not by arbitrary file size.
4. Introduce request schemas and standardized errors only when existing error
   contracts remain compatible.
5. Move SQL into repositories where that improves clear ownership and
   testability; avoid a repository abstraction for simple one-off reads.
6. Add idempotency and transaction tests for payment, wallet, inventory,
   coupon, membership, and payout flows.

Exit criteria:

- Route handlers are focused on HTTP concerns.
- Contracts and tenant checks remain covered.
- Domain behavior can be tested without invoking Next.js route runtime where
  practical.

### W4 - Frontend and reusable UI boundaries

Status: Platform session verification now uses a reusable abort-aware request
hook; large-page splitting remains open.

- Added `hooks/use-abortable-request.js` for abort, loading, data, error, and
  stale-unmounted request handling.
- Platform layout verification passes an `AbortSignal` to `platformApi("me")`
  and ignores abort errors.
- Added abort-error unit coverage.

Refactor independently by surface:

1. Marketing/signup
2. Storefront catalog/product
3. Cart/checkout/customer account
4. Booking and availability
5. Business dashboard/settings
6. Orders and POS
7. Products/categories/inventory/resources/outlets
8. Customers/membership/wallet/coupons
9. Team/staff
10. Platform
11. Partner

For each page:

- Separate data/state hooks from rendering where it improves comprehension.
- Split dialogs/forms/table sections by distinct responsibilities.
- Reuse existing primitives before adding new shared components.
- Preserve responsive, keyboard, accessibility, and PWA behavior.
- Keep server/client component boundaries intentional.
- Verify all loading, empty, error, and success states.

Exit criteria:

- No behavior changes beyond explicitly approved improvements.
- Each extracted part has a clear responsibility and focused tests.
- No shared component contains page-specific business rules.

### W5 - Performance and scale

Status: Health now probes PostgreSQL and pool counters are exposed through an
internal runtime-metrics helper; route latency, query-plan, and browser baselines
remain open.

1. Capture current API, database, route bundle, and browser metrics.
2. Use query plans and workload evidence before adding indexes.
3. Apply pagination to high-growth lists without silently changing existing
   client contracts.
4. Optimize database projections and reduce heavy list payloads.
5. Dynamically load heavy chart/import/export/QR/image dependencies where
   measurable.
6. Add caches only with explicit invalidation rules.
7. Move slow external side effects to idempotent jobs after operational
   monitoring exists.
8. Define retention and archival rules with accounting/audit requirements.

Exit criteria:

- Before/after measures use the same workload and environment.
- Improvements are reported as measured only when supported by data.
- No financial or security invariant was weakened to improve latency.

### W6 - Dependency and maintainability enforcement

Status: File-size reporting is implemented; fail-closed CI is gated by the
existing 43-file baseline and remains a follow-up after baseline exceptions or
splitting.

- Added `npm run audit:dependencies` for direct package-reference evidence,
  duplicate lockfile visibility, and relative import-cycle detection.
- The current scan reports zero relative import cycles and one lockfile.
  Package entries with no direct source reference remain unresolved candidates,
  not removals.

- Added `lib/core/file-size-audit.mjs` and `npm run audit:file-size`.
- Reports hard-limit files above 1,000 lines and warning-level files above 800
  lines across `app`, `lib`, `components`, `hooks`, and `types`.
- `--fail` provides a non-zero exit once an exception policy or split baseline
  is ready.

1. Generate dependency and circular-import reports.
2. Record current package usage before removal or upgrades.
3. Add CI checks for formatting, lint, type/build, test, and file size.
4. Enforce the 1,000-line maximum for ordinary application source.
5. Review files at 800 lines and split before they grow beyond the limit.
6. Document any justified exception and owner.

Exit criteria:

- CI prevents new non-exempt files from exceeding 1,000 lines.
- Circular imports are absent or documented with approved exceptions.
- Dependency changes are backed by usage/build/security evidence.

### W7 - Deployment and observability

Status: Health now reports database readiness and non-secret deployment
metadata; migration-before-traffic, production seed isolation, log/APM
integration, and background jobs remain open.

- Build no longer runs the demo seed through `postbuild`.
- `deploy:prepare` applies migrations explicitly before traffic.
- Demo seeding is fail-closed unless `ALLOW_DEMO_SEED=true`.
- API middleware now accepts or creates an `X-Request-Id`, passes it downstream,
  and returns it on API responses/preflight.

1. Separate build, migration, seed, and runtime startup responsibilities.
2. Validate required environment settings.
3. Add request IDs, structured logs, error tracking, query timing, and pool
   metrics.
4. Define readiness, health, deployment, backup, restore, and rollback steps.
5. Add queues only for workloads that need retries/backoff and have idempotent
   behavior.

Exit criteria:

- A release can be monitored and rolled back without relying on process-local
  state.
- Background tasks and callbacks are observable and replay-safe.

### W8 - Final compatibility and closeout

Status: A safe local closeout harness is available; live API/database/E2E,
performance, and external-integration verification remain open.

- `npm run verify:closeout` runs unit tests, API inventory, file-size audit,
  and dependency/cycle audit.
- It intentionally excludes live database migrations, demo seeds, OTP delivery,
  payment callbacks, and external smoke scripts.
- CI runs the safe closeout harness and production build on `main`,
  `develop`, and pull requests. Live database and external integrations remain
  separately gated.

1. Run the complete regression checklist.
2. Verify all routes, feature contracts, tenant boundaries, and data invariants.
3. Compare API shapes and core workflow outcomes against baseline.
4. Re-run the 1,000-line and circular dependency checks.
5. Review performance deltas and known limitations.
6. Update architecture, API, database, security, testing, and deployment docs.
7. Record incomplete work and residual risks.

## Feature Contract Template

Copy this record for each feature before making changes:

```text
Feature:
Owner:
User workflows:
UI pages/components:
API route(s), methods, request/response/error contracts:
Authentication/roles/permissions/module gates:
Tenant/outlet scope:
Domain services:
Database tables/columns/constraints/indexes:
Transaction and idempotency rules:
External integrations/background effects:
Existing behavior/compatibility constraints:
Baseline tests and measurements:
Implementation changes:
Post-change verification:
Rollback:
Approval:
```

## Definition of Done for Every Refactor Slice

- Existing behavior is characterized before the change.
- API and database contracts are mapped to all known callers.
- Security and tenant/outlet rules are verified.
- The change is narrowly scoped and reversible.
- Automated tests cover the moved or changed behavior.
- No unrelated behavior is changed.
- Build and relevant checks pass.
- Performance claims are measured, not inferred.
- Documentation and file-size report are current.

## Stop Conditions

Stop and request review if:

- A change requires an undocumented API or database behavior change.
- Existing customer data cannot be mapped losslessly.
- A critical workflow lacks characterization and cannot be safely inferred.
- A tenant boundary, financial invariant, permission rule, or external
  integration becomes ambiguous.
- Rollback would require destructive data operations without a tested restore.

## Recommended First Implementation Batch

After explicit approval, start with W0 for one bounded workflow and W1
transaction correctness:

1. Create a test database fixture and contract record for tenant signup.
2. Reproduce the current signup transaction behavior.
3. Change only the transaction boundary to a dedicated client.
4. Verify success, forced failure rollback, duplicate signup, and concurrent
   signup behavior.
5. Keep API response and database schema unchanged.
6. Review the diff before beginning the next workflow.

This is the recommended starting batch, not authorization to modify source code.
