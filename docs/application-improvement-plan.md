# Indocia Application Improvement Plan

Date: 2026-12-11

## Executive Summary

Indocia is a substantial Next.js 15 application with multiple product surfaces:
marketing, tenant storefronts, business operations, platform administration,
partner operations, public APIs, PWA support, and web push. The application has
a strong domain model and already separates many concerns into reusable domain
libraries for authentication, orders, inventory, memberships, coupons,
payments, notifications, and outlet/staff access.

The highest-priority work is to correct transaction handling in signup flows,
make environment and security configuration fail safely, replace the
runtime-migration pattern with a real migration system, and reduce the most
monolithic UI/API files. The next priority is to add automated testing and
observable performance baselines before further feature expansion.

The production build currently completes compilation, type/build validation,
and static generation successfully. The repository does not currently include
an integrated JavaScript test runner or test script, and the checked-in Python
tests are preview-environment smoke/API scripts rather than a portable local
CI suite.

## 1. Application Map

### Technology

- Next.js 15 App Router
- React 18
- PostgreSQL through `pg`
- Custom JWT authentication
- Zustand for selected client state
- Supabase for phone OTP
- Tailwind CSS and shadcn/Radix components
- Cloudinary for media
- Web Push and service-worker support
- Cashfree and manual/UPI payment flows
- Standalone Next.js deployment output

### Main surfaces

| Area | Location | Responsibility |
| --- | --- | --- |
| Marketing | `app/(marketing)/` | Public landing pages, industry pages, pricing, signup |
| Storefront | `app/t/[slug]/`, `components/slug/` | Tenant catalog, cart, checkout, account, booking |
| Business dashboard | `app/business/`, `components/business/` | Orders, products, customers, inventory, staff, outlets |
| Platform administration | `app/platform/`, `components/platform/` | Tenants, users, plans, features, analytics |
| Partner portal | `app/partner/`, `components/partner/` | Referrals, commissions, payouts, team |
| Public/private APIs | `app/api/` | REST-style route handlers for all product surfaces |
| Domain libraries | `lib/` | Database, auth, pricing, stock, membership, access, notifications |

### Cross-cutting architecture

- API authorization is centralized in `app/api/_lib/auth.js`.
- The database pool and schema bootstrap are centralized in `lib/mongodb.js`.
- Tenant, module, outlet, permission, and route-access rules are spread across
  domain-specific libraries under `lib/`.
- The UI uses feature-oriented pages plus reusable template and POS components.
- PostgreSQL schema evolution and seed/backfill logic are included in
  `ensureSchema()` and the seed module.

## 2. Verified Findings

### P0 - Correctness / data integrity

#### P0.1: Signup routes use pool-level `BEGIN`/`COMMIT` incorrectly

Affected:

- `app/api/(public)/signup/route.js`
- `app/api/(public)/signup/phone/route.js`
- `lib/seed.js`

The routes call `db.query("BEGIN")`, then later call `db.query(...)` and
`db.query("COMMIT")` on a `pg.Pool`. A pool does not guarantee that these calls
use the same PostgreSQL connection. The operations can commit or roll back on
different pooled connections, and the apparent transaction provides no atomic
guarantee.

Risk:

- Partial tenant, user, catalog, or resource creation
- Orphaned records after a downstream insert fails
- Incorrect rollback behavior under concurrency

Required change:

1. Acquire a dedicated client with `db.connect()`.
2. Run `BEGIN`, all inserts, and `COMMIT` on that client.
3. Run `ROLLBACK` on the same client and always release it in `finally`.
4. Add a signup transaction integration test that forces a post-tenant insert
   failure and verifies that no tenant/user rows remain.

#### P0.2: Runtime schema evolution is the migration mechanism

Affected:

- `lib/mongodb.js`
- Nearly every API route and domain library calls `ensureSchema()`

`ensureSchema()` is a 5,000+ line module containing table creation, renames,
backfills, indexes, and data migrations. It may run from first requests and
from many serverless/runtime processes.

Risk:

- Startup/request latency during cold starts or first deploy
- Deployment races between application instances
- Data-changing migrations hidden inside normal request handling
- Difficult rollback and inability to prove migration completeness
- Large blast radius for each database change

Required change:

1. Move schema changes to versioned SQL migrations.
2. Run migrations explicitly during deployment, before traffic shifts.
3. Keep application startup read-only except for emergency compatibility code.
4. Add migration checks and a migration history table.
5. Retain `ensureSchema()` only for a limited compatibility/bootstrap period,
   with no destructive or data-transforming behavior.

#### P0.3: Secrets and security headers need production-safe defaults

Affected:

- `lib/auth.js`
- `next.config.js`
- `.env.example`

`lib/auth.js` falls back to `dev-secret` when `JWT_SECRET` is absent.
Production access without a secret should fail closed. In addition,
`next.config.js` previously permitted wildcard CORS headers and disabled
framing protections by setting `ALLOWALL` / `frame-ancestors *`; those settings
have now been replaced by middleware allowlist checks and deny framing.

Risk:

- Predictable JWT signing only occurs if a deployment accidentally uses the
  fallback
- Broad cross-origin browser access
- Clickjacking or unintended embedding exposure

Required change:

1. Throw during server startup if `JWT_SECRET`, database credentials, or
   required payment/push secrets are missing in production.
2. Replace wildcard CORS with an exact origin allowlist. Implemented for API
   cross-origin requests via `CORS_ORIGINS`; wildcard entries are ignored.
3. Add deny-by-default `X-Frame-Options` and CSP frame rules. Approved embedding
   origins must be added through a deliberate future policy change.
4. Define the environment variable contract and deployment validation.

Implementation progress: production startup now rejects a missing
`JWT_SECRET`, and signing/verification no longer fall back to `dev-secret` in
production. Database/payment/push secret validation, CORS allowlisting, and
frame-policy hardening remain outstanding.

#### P0.4: Auth tokens are held in browser local storage

Business, customer, partner, and platform sessions place tokens in
`localStorage` and send them as bearer tokens.

Risk:

- Any XSS significantly increases account compromise impact
- Server-side platform-session revocation via `jti` is implemented; refresh
  session rotation and customer/partner/business revocation mechanisms remain
  open.
- Browser sessions still use the custom JWT implementation and localStorage;
  platform/business audience separation is implemented, while customer/partner
  tokens and the cookie migration remain separate work.

Required change:

1. Prioritize an HTTP-only, secure, same-site cookie session for browser apps.
2. Separate short-lived access tokens and rotated refresh sessions.
3. Add explicit logout server invalidation.
4. Until migration is complete, require strict CSP and script/dependency
   hygiene and minimize privileged token lifetimes.

Implementation progress: JWT structure, algorithm, signature, and expiry
validation have been hardened, but browser tokens are still stored in
`localStorage`. The platform layout now validates its session through the
server-protected platform `me` endpoint. Platform login now has a dedicated
OTP flow, audience, HttpOnly platform cookie, and database-backed `jti`
revocation are implemented. Rotation, live migration adoption, and the
remaining actor cookie migrations remain open.

### P1 - Reliability / performance

#### P1.1: Large monolithic files increase change risk

The largest implementation surfaces include:

- `app/business/orders/page.js`
- `app/business/products/page.js`
- `app/business/features/page.js`
- `app/business/settings/page.js`
- `app/api/(private)/platform/route.js`
- `app/api/(private)/business/orders/[id]/route.js`
- `lib/mongodb.js`
- `components/pos/layout/pos-workspace.jsx`
- `components/slug/pages/booking-page.jsx`

Risk:

- Slow code review and high merge-conflict probability
- Difficult unit testing and accidental behavior coupling
- Repeated data/state logic across nearby screens

Recommended split:

1. Extract route/service/domain modules from API handlers.
2. Split dashboard pages into list, filter, detail, dialog, and form slices.
3. Move SQL-heavy read models out of route handlers into repository/query
   modules.
4. Set a working limit (for example 500-800 lines) and require an exception
   for new monoliths.

#### P1.2: No JavaScript test suite is wired into package scripts

The repository has a Node built-in test runner and Python smoke scripts.
`package.json` has build, test, migration, inventory, audit, seed, and runtime
scripts. A lint script and CI request-ID/reporting enforcement remain open.

Risk:

- No repeatable CI gate
- Frontend behavior is untested
- Domain logic can regress across highly coupled modules

Required change:

1. Add Vitest/Jest for pure domain functions and React components.
2. Add Playwright for critical login, catalog, cart, checkout, order, and
   booking flows.
3. Add PostgreSQL integration tests for signup, wallet, coupons, inventory,
   refunds, and status transitions.
4. Add `test`, `test:unit`, `test:e2e`, and `lint` package scripts.

#### P1.3: Database queries and request fan-out need profiling

The application uses a 10-client pool and many route-level queries. The orders
routes combine projections, lateral invoice joins, counts, filters, and
aggregates, while dashboard pages may also fetch multiple independent resources.

Risk:

- Slow tenant list/detail screens
- Pool saturation if large operations fan out
- Repeated `ensureSchema()` or live-configuration lookups
- Unknown index/query-plan performance at larger tenant sizes

Recommended change:

1. Remove per-route `ensureSchema()` calls after deployment migrations.
2. Record slow-query logs and `EXPLAIN (ANALYZE, BUFFERS)` for heavy routes.
3. Add pagination/cursor behavior consistently to list APIs.
4. Replace sequential independent dashboard calls with server endpoints or
   parallel `Promise.all` reads where independently available.
5. Add SQL query budgets and production APM traces.

#### P1.4: Request validation is not centralized

Zod exists in dependencies, but route validation is mostly manual field checks
and ad hoc normalization. Different handlers may return different validation
error shapes.

Risk:

- Inconsistent 400 responses
- Missing server-side validation around nested JSON
- Repeated parsing and normalization
- More difficult API versioning

Recommended change:

1. Introduce Zod schemas for public create/update request families.
2. Create route wrappers for parse, auth, tenant scope, module, and response.
3. Keep SQL parameterization and tenant scoping in domain repositories.
4. Standardize machine-readable error codes.

#### P1.5: Abuse controls are not visible in the core request stack

There is no obvious shared rate limiter or centralized OTP/login request guard
in the core API routes.

Risk:

- OTP and login abuse
- Public signup/check-slug/checkout traffic abuse
- Payment-proof or notification endpoint misuse
- No consistent backoff behavior

Recommended change:

1. Add edge or service-level rate limiting before public mutations.
2. Apply separate limits to login, OTP, signup, checkout, and payment callbacks.
3. Deduplicate repeated storefront/visitor events server-side.
4. Record security events in the existing platform audit infrastructure.

### P1.6: Password verification may fail on malformed stored values

`verifyPassword()` in `lib/auth.js` decodes a stored hash and calls
`timingSafeEqual` without length validation or a surrounding catch. A malformed
database value can throw or expose inconsistent behavior.

Recommended change:

- Validate that the salt/hash formats and decoded lengths are exact.
- Return `false` for malformed records.
- Centralize password policy and consider a maintained authentication library
  or migration to Argon2/bcrypt in a future major auth upgrade.

Implementation progress: `verifyPassword()` now validates the password type,
exact salt/hash encodings, and field count before scrypt and constant-time
comparison. Malformed stored values return `false`; algorithm migration
remains a separate future decision.

## 3. Reusability Improvements

### 3.1 Introduce clear domain service boundaries

Use this common shape:

```text
app/api/<area>/<resource>/route.js
  -> authorization + validation
  -> lib/<domain>/<use-case>.js
  -> lib/<domain>/repository.js
  -> PostgreSQL
```

Recommended initial extraction areas:

1. Order create/list/update lifecycle
2. Checkout and payment state
3. Customer wallet and points
4. Tenant/onboarding signup
5. Membership and coupon reward settlement
6. Inventory and stock movement

### 3.2 Consolidate API response and error handling

Existing helpers in `app/api/_lib/helpers.js` are useful. Add:

- Typed error class or machine-readable error catalog
- Shared route wrapper for unauthorized, forbidden, suspended, and upgrade
  responses
- Consistent pagination metadata
- Consistent JSON/error serialization
- Request ID propagation

### 3.3 Split large frontend pages

For orders, products, settings, team, and POS, extract:

- URL/filter state hooks
- Data loaders and mutation hooks
- Table/list components
- Empty/loading/error states
- Create/edit dialogs
- Status badges/steppers
- Domain formatters

This should preserve the existing components and domain helpers rather than
creating a parallel UI system.

### 3.4 Standardize data-fetch hooks

There are 239 fetch/useEffect-style occurrences across UI areas. Introduce a
single client API layer with:

- Required bearer-token handling
- Abort-controller support
- Retry policy
- 401/403/410 handling
- Cache/in-flight deduplication
- Typed loading/error state

Where React Server Components can avoid duplicate client fetches, use server
data loading for non-interactive pages.

### 3.5 Centralize configuration

Create environment/config modules for:

- Database
- JWT/session
- Supabase
- Cloudinary
- Web Push
- Cashfree
- WhatsApp
- Google Places
- Platform messaging

This should expose whether a feature is enabled and fail at startup when an
enabled integration lacks required configuration.

## 4. Performance Improvements

### Immediate

1. Disable runtime data migrations after deployment migration adoption.
2. Paginate orders and large dashboard lists consistently.
3. Add tenant/outlet/status indexes based on actual query plans.
4. Cache stable tenant/theme/module configuration on the server.
5. Remove duplicate fetches on initial page and layout mount.
6. Add loading skeletons and stream independent sections.
7. Reduce heavy client bundles in POS and cart pages.

### Frontend

1. Measure route bundle size and server/client component boundaries.
2. Dynamically import rich/interactive dependencies such as QR, Excel, PDF,
   charts, and print utilities.
3. Replace full-catalog client hydration with server projections or paged
   queries where appropriate.
4. Virtualize very large tables/lists.
5. Add image dimensions, responsive sources, and bounded product-image sizes.
6. Debounce search and cancel stale requests.

### Database

1. Review all `SELECT *` and JSON-heavy reads for unnecessary payload.
2. Materialize or cache expensive dashboard aggregates.
3. Enforce tenant/outlet predicates on every tenant-scoped query.
4. Use cursor pagination for activity and order lists.
5. Partition or archive high-volume event/activity tables if growth warrants.
6. Set statement timeouts and connection limits by workload.

### Build/deployment

1. Keep standalone output and externalize only necessary server dependencies.
2. Add build-size reporting and route-level budgets.
3. Run migrations before server replacement/rollout.
4. Add health/readiness and database pool metrics.

## 5. Scalability Improvements

### Multi-tenant isolation

- Add automated tests that always verify tenant IDs in SQL reads and writes.
- Establish a repository convention that tenant scope is mandatory.
- Add audit tooling to find tenant-scoped tables/queries missing tenant filters.
- Introduce row-level security in the future only after a migration plan and
  exhaustive integration coverage.

### Event and job processing

Use explicit queues/workers for:

- Push notifications
- WhatsApp delivery
- Invoice generation
- Analytics aggregation
- Stock/coupon settlement where delay is acceptable
- Partner commission/payout calculations

Avoid large transaction scopes that span external APIs or user-facing waits.

### Horizontal scaling

- Keep application instances stateless.
- Store no required mutable process state outside PostgreSQL/cache.
- Replace schema/seed globals with deployment-time tasks.
- Ensure webhook handlers are idempotent.
- Use advisory locks or database unique constraints for cross-instance jobs.

### Data growth

The current schema has likely high-volume areas: activity events,
storefront visits, order events, notifications, wallet transactions,
stock movements, customer auth events, and traffic events.

Define:

- Retention windows
- Archive tables/export jobs
- Indexes for time-window queries
- Cleanup jobs
- Capacity thresholds and alerting

## 6. Testing and Quality Program

### Baseline CI pipeline

1. Install dependencies.
2. Run secret/config validation.
3. Run migration validation.
4. Run lint/type checks.
5. Run unit/domain tests.
6. Run PostgreSQL integration tests.
7. Run critical Playwright flows.
8. Run production build.

### Priority test areas

#### Critical data integrity

- Tenant/signup partial failure
- Checkout idempotency
- Order status transitions
- Wallet debit/refund
- Membership usage/reversal
- Coupon bind/reward/clawback
- Inventory deduction/restoration
- Booking resource availability
- Partner payout and commission lock/claim

#### Security

- Cross-tenant read/write attempts
- Suspended tenant access
- Staff permission boundaries
- Platform-only route protection
- Invalid/expired JWTs
- Public webhook signature verification
- Rate-limit behavior

#### Performance

- 10k/100k order and activity rows
- Large storefront catalog
- Complex order filtering and stage counts
- Concurrent wallet/inventory updates
- Concurrent signup/checkout

## 7. Phased Delivery Plan

### Phase 1 - Safety (1-2 weeks)

- Fix signup/phone/seed transaction handling
- Make JWT/database production configuration fail fast
- Lock down CORS/frame policies
- Remove or isolate direct demo credential assumptions in test scripts
- Add health/readiness and basic structured logging
- Establish CI build and lint gates

Exit criteria:

- Signup rollback is integration-tested
- Production startup rejects missing secrets
- No wildcard CORS/CSP framing in production
- Build and migration checks run in CI

### Phase 2 - Testability and migrations (2-4 weeks)

- Add versioned database migrations
- Move schema and seed execution out of request startup
- Add unit tests for auth, pricing, status, permissions, and stock logic
- Add PostgreSQL integration tests for critical mutations
- Split the two largest API handlers and one large frontend page

Exit criteria:

- Fresh and upgraded databases converge using migrations
- Zero app-route calls require `ensureSchema()`
- Critical financial mutations pass integration tests

### Phase 3 - Performance (3-6 weeks)

- Profile top 10 slow endpoints
- Add indexes and pagination based on measured plans
- Add server data-fetch/caching strategy
- Split large bundles and optimize images
- Add APM, slow-query and pool metrics

Exit criteria:

- P95 route targets documented and enforced
- Heavy lists are paginated
- Dashboard cold-load data fetches are measured and bounded

### Phase 4 - Scale and operations (6-12 weeks)

- Extract notification and background jobs
- Harden horizontal deployment
- Add retention/archival policy
- Introduce session refresh/revocation
- Standardize schemas and route wrappers
- Split remaining monoliths

Exit criteria:

- Concurrent replicas are supported
- External integrations are retried/idempotent
- Session/account compromise can be revoked
- Tenant security invariants are continuously tested

## 8. Suggested Service-Level Objectives

Targets should be calibrated after production telemetry is available. Initial
targets:

| Metric | Initial target |
| --- | --- |
| Marketing/storefront TTFB | P95 below 800 ms |
| Auth and account APIs | P95 below 500 ms |
| Catalog/product APIs | P95 below 700 ms |
| Orders list/detail APIs | P95 below 1 s |
| Checkout mutation | P95 below 1.5 s |
| Database pool wait | P95 below 100 ms |
| API error rate | Below 1% excluding 4xx validation |
| Build completion | Within 10 minutes |
| Migration failure recovery | Rerunnable and backwards-reviewed |

## 9. Architecture Strengths to Preserve

- Strong separation of domain logic across `lib/` modules
- Centralized business permissions and module gates
- Tenant/outlet-aware schema and route access
- Invoice and order workflow handling
- Reuse of shared UI components and templates
- PWA and storefront subdomain support
- Standalone deployment configuration
- Existing transaction use in several financially sensitive domains
- Existing lateral joins and server-side list scopes in the orders API

## 10. Recommended Documentation Additions

- Architecture decision records for auth, database, payment, and migration
- API contract and error-code documentation
- Tenant and outlet scoping guide
- Deployment and migration runbook
- Local development setup with database and test credentials
- Background-job and webhook runbook
- Security incident and secret rotation procedure
- Performance measurement and query review guide

## 11. Coverage Check Against the Full Audit Prompt

The following deliverables were identified as missing or only partially
covered by the original report. They are now tracked in dedicated documents
or added below.

| Audit requirement | Status | Location |
| --- | --- | --- |
| Complete existing architecture analysis | Covered | Sections 1-2 |
| Complete current folder structure | In progress | `docs/folder-structure/current-folder-structure.md` |
| Optimized folder structure | In progress | `docs/folder-structure/optimized-folder-structure.md` |
| Frontend architecture | Covered at summary level | `docs/architecture/frontend-architecture.md` |
| Backend architecture | Covered at summary level | `docs/architecture/backend-architecture.md` |
| Reusable component inventory | Partially covered | `docs/components/reusable-components.md` |
| Backend reusable service inventory | Partially covered | `docs/backend/services-documentation.md` |
| Code duplication report | Added | `docs/architecture/reusability-audit.md` |
| File-size audit | Added | `docs/architecture/file-size-audit.md` |
| Security audit and recommendations | Added | `docs/security/security-audit.md`, `docs/security/security-recommendations.md`, `docs/security/security-best-practices.md` |
| Performance audit and recommendations | Added | `docs/performance/performance-audit.md`, `docs/performance/optimization-recommendations.md` |
| Dependency mapping | Pending deeper import/build review | `docs/architecture/dependency-mapping.md` |
| Migration plan | Added | `docs/migration/migration-plan.md` |
| Rollback plan | Added | `docs/migration/rollback-plan.md` |
| Testing strategy | Added | `docs/testing/testing-strategy.md` |
| Regression checklist | Added | `docs/testing/regression-checklist.md` |
| Deployment architecture | Added | `docs/deployment/deployment-architecture.md` |
| Architecture decision records | Added | `docs/architecture/architecture-decisions.md` |

“In progress” and “pending” entries are intentionally not represented as
completed audits. They require a complete import graph, route inventory,
component inventory, or runtime measurement before they can be final.

## 12. Strict File-Size Finding

No application source-code file should exceed 1,000 lines. The audit found
the following ordinary application files above that limit:

The live audit reports 43 hard-limit files across 589 scanned source files
when run with `npm run audit:file-size`. The table below is historical priority
evidence and must be regenerated after large edits or splits.

| File | Lines | Primary responsibility | Required action |
| --- | ---: | --- | --- |
| `app/business/orders/page.js` | 7,967 | Order/booking dashboard, POS, filtering, dialogs | Split by feature slice; do not refactor incrementally by line count alone |
| `lib/mongodb.js` | 5,654 | Schema, database pool, migrations, backfills | Move migrations to versioned SQL; extract remaining domain schema helpers |
| `app/business/features/page.js` | 3,907 | Feature catalog, checkout, module management | Split catalog, activation, payment, and dialogs |
| `app/business/products/page.js` | 4,467 | Product/service CRUD and POS-facing configuration | Split list, forms, variants, options, and dialogs |
| `app/business/settings/page.js` | 3,889 | Tenant configuration across many domains | Split by settings section/domain |
| `app/t/[slug]/cart/page.js` | 3,310 | Cart, checkout, scheduling, customer, delivery, payment | Split cart state, customer form, delivery, scheduling, and payment |
| `components/slug/pages/booking-page.jsx` | 3,506 | Public booking workflow | Split availability, resource, customer, and payment sections |
| `components/pos/layout/pos-workspace.jsx` | 3,768 | POS state, catalog, cart, checkout | Split workspace sections and domain hooks |
| `app/api/(private)/platform/route.js` | 4,208 | Platform tenant, user, plan, feature operations | Split route/resource handlers and service modules |
| `app/api/(private)/business/orders/[id]/route.js` | 2,845 | Order detail lifecycle and mutations | Split read model, status/payment/resource mutations |
| `components/slug/common/account-sections.jsx` | 2,431 | Customer account tabs and actions | Split account feature sections |
| `app/business/team/page.js` | 2,217 | Team, staff, shifts, attendance | Split team management, shift, and attendance features |
| `app/platform/analytics/page.js` | 1,694 | Platform analytics dashboard | Split metrics, charts, filters, and data hooks |
| `components/pos/cart/pos-cart.jsx` | 1,457 | POS cart | Split cart rows, totals, discounts, and mutations |
| `lib/industry-landing-data.js` | 1,872 | Marketing industry landing data | Split data by industry or content generator |
| `components/slug/templates/classic-template.jsx` | 1,344 | Storefront classic template | Split template sections and shared primitives |
| `app/business/page.js` | 1,522 | Business dashboard | Split metrics, charts, activity, and quick actions |
| `lib/membership.js` | 1,804 | Membership domain logic | Split plans, enrollment, usage, wallet, and repositories |
| `components/business/app-header.jsx` | 1,454 | Dashboard header/navigation | Split header, outlet, user, notifications, and mobile sections |
| `components/slug/templates/industry/hotel-template.jsx` | 1,474 | Hotel storefront template | Extract hotel-specific sections and shared templates |
| `app/(marketing)/signup/page.js` | 1,409 | Signup workflow | Split industry, account, location, and payment steps |
| `app/api/(public)/booking/route.js` | 1,474 | Public booking creation | Move validation/business logic to booking service |
| `app/business/categories/page.js` | 1,418 | Category CRUD/template configuration | Split category list, editor, template, and reorder |
| `lib/templates.js` | 1,839 | Storefront template/catalog configuration | Split schema/catalog data from resolution utilities |
| `lib/coupons.js` | 1,359 | Coupon/coupon reward domain | Split program, binding, reward, clawback, and repositories |
| `components/slug/templates/restaurant-template.jsx` | 1,287 | Restaurant storefront template | Split restaurant sections and shared template primitives |
| `components/pos/shared/pos-dialogs.jsx` | 1,413 | Shared POS dialogs | Split dialogs by responsible workflow |
| `app/api/(private)/business/orders/route.js` | 1,288 | Order list/create | Split list query, create mutation, and projections |
| `app/business/customers/[id]/page.js` | 1,187 | Customer detail | Split profile, wallet, orders, and returns |
| `lib/seed.js` | 1,271 | Demo seed and backfills | Move seed data to versioned seed modules; keep postbuild seeding audited |
| `app/platform/partners/page.js` | 1,090 | Partner operations UI | Split list, detail, payouts, and follow-ups |
| `components/slug/modes/menu-mode.js` | 1,231 | Menu storefront mode | Split presentation, filtering, and cart interactions |
| `lib/partners.js` | 1,247 | Partner domain | Split account, team, referral, commission, payout repositories |
| `app/business/marketing/page.js` | 1,122 | Marketing automation UI | Split campaign/configuration sections |
| `components/slug/templates/business-template.jsx` | 1,004 | Generic business template | Extract sections and use shared template components |
| `app/platform/bulk-data/page.js` | 1,068 | Bulk-data operations | Split upload/preview/import/export features |
| `lib/platform-analytics.js` | 1,147 | Platform analytics queries | Split metric families and repositories |

The exact list must be regenerated after every split or large edit. Generated
code, migration SQL, vendor code, lockfiles, and framework-generated snapshots
remain the only documented exceptions.

## 12.1 Mandatory Platform-Admin / Business Separation

The platform administration panel must remain a separate login and session
boundary from tenant/business signup and business login.

### Current implementation

- Platform administrators remain `role = "admin"` users with no tenant.
- `/platform/login` is a dedicated OTP login page backed by
  `/api/platform/login`; the API verifies the phone session and requires an
  active, tenantless platform administrator.
- The dedicated platform login OTP endpoint sends a code only when the phone
  matches an active, tenantless platform-admin record. Non-matching requests
  receive a generic response without an OTP being sent.
- Platform JWTs use the `platform` audience and an eight-hour expiry. Business
  signup/login JWTs use the `business` audience.
- Protected platform APIs require the platform audience and verify the live
  active administrator record. Business API authentication rejects platform
  tokens; legacy tenant-bound business tokens remain accepted during migration.
- The business login API rejects platform administrators with a
  `platform_login_required` response, and the business login page directs them
  to `/platform/login`.
- The platform JWT is stored in the `indocia-platform-session` HttpOnly cookie
  (eight-hour lifetime, `SameSite=Lax`, `Secure` in production); the login API
  does not return the JWT in its JSON response. Platform OTP verification uses
  a non-persistent Supabase client. Logout expires only the platform cookie.
- Existing platform sessions stored in localStorage no longer authenticate;
  admins must sign in again. Business, customer, and partner session storage is
  unchanged.

### Required future state

1. Keep the dedicated platform-admin login/API and audience boundary in place.
2. Do not allow `/api/business/login` or `/signup` to establish a platform-admin
   session.
3. Do not allow a platform-admin session to become an implicit tenant-business
   session.
4. Continue using explicitly named platform and business JWT audiences.
5. Keep the server-side action-to-permission map complete and tested for every
   `/api/platform/...` operation; decide whether empty permission lists retain
   their current legacy full-access behavior.
6. Preserve `/platform/*` tenant isolation and prevent direct route access
   by business users, even if they hold a valid business token.
7. Keep business signup and business login free of platform-admin session
   issuance.
8. Migrate the remaining business, customer, and partner browser sessions to
   secure HTTP-only cookies or an equivalent protected session design; add
   revocation/rotation where practical. The platform-admin session already
   uses its dedicated HTTP-only cookie.

The platform panel may share the same physical users table or common UI
components for a migration period, but it must not share the business signup or
business login entry point.

### Migration constraints

- Existing platform sessions stored in localStorage must sign in again through
  `/platform/login`; keep legacy tenant-bound business tokens working during
  their transition.
- Preserve existing platform credentials and permissions during migration.
- Do not clear the business session when platform users sign in or out.
- The platform logout endpoint revokes the signed session `jti` in
  `platform_sessions` and clears the browser cookie. The migration must be
  applied before revocation becomes effective; remaining actor-session cookie
  migrations are still open.

### Regression coverage

- Business owner cannot access `/platform` or `/api/platform/...`.
- Staff user cannot access `/platform` or `/api/platform/...`.
- Platform admin cannot be created implicitly by business signup.
- Platform admin cannot use business-only APIs unless explicitly granted for
  another audited workflow.
- Platform admin login works only through the dedicated platform entry point.
- Business login returns `platform_login_required` for platform administrators.
- Expired, malformed, reused, or locally forged platform sessions are rejected.
- Platform permission changes take effect according to the approved session
  policy.

The audience helper has focused unit tests. Database-backed endpoint and
browser-flow integration tests remain required.

## 13. Read-Only Audit Boundary and Approval Gate

The sequenced, full-application implementation plan, workstream dependencies,
acceptance criteria, and first bounded implementation batch are in
[Full-Application Refactor Execution Plan](migration/full-app-refactor-execution-plan.md).
The audit verified 565 application source files, 37 files above the 1,000-line
limit, and 110 API route handlers. Workstream W0 completes the remaining
feature-by-feature inventories and test baselines before the affected code is
refactored; this is intentional and prevents unverified assumptions from
becoming implementation requirements.

The work completed so far is read-only analysis and documentation. Per the
master prompt, no application source code or folder structure will be moved
until the documentation and migration plan are reviewed and approved.

Before implementation:

1. Ensure the Git worktree is understood and unrelated changes are preserved.
2. Create a dedicated implementation branch.
3. Record the baseline build and test status.
4. Create behavior snapshots for critical workflows.
5. Identify API, database, and UI contracts that must remain unchanged.
6. Add or run regression tests before structural edits.

Structural edits must be low-risk and incremental. API contracts and database
behavior require explicit approval before change.
