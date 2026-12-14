# Migration and Implementation Plan

For the complete workstream sequence, dependencies, risk/approval matrix,
definition of done, and first implementation batch, see the
[Full-Application Refactor Execution Plan](full-app-refactor-execution-plan.md).

> The approval gates before source changes in Phases 1 and 3 were superseded on
> 12 Dec 2026 ([ADR-005](../architecture/architecture-decisions.md)). Changes to
> API contracts or database behavior still need approval.

## Phase 1: Read-only Audit

- Inspect complete frontend, backend, shared modules, config, integrations,
  database, tests, and deployment.
- Record file sizes, route inventory, dependencies, and runtime baselines.
- Wait for approval before source changes.

## Phase 2: Documentation

Complete architecture, security, performance, testing, migration, and rollback
documents before implementation.

## Phase 3: Architectural Review

Review:

- Breaking-change risk
- API contract compatibility
- Database behavior
- Component extraction dependencies
- Test coverage gaps

No implementation starts until approval.

## Phase 4: Incremental Implementation

Recommended order:

1. Transaction and configuration safety
2. Test and CI baseline
3. Database migration strategy
4. API/route service extraction
5. Monolithic frontend splitting
6. Performance and caching changes

Every phase receives small commits and verification.

Migration foundation status:

- `migrations/` contains ordered `.up.sql` and optional `.down.sql` files.
- `npm run migrate -- status` reports ledger-backed migration state.
- `npm run migrate -- up` applies pending migrations with an advisory lock and
  dedicated-transaction execution.
- The first migration creates only `schema_migrations`; it does not claim that
  the live application schema is fully adopted or migrated.

## Phase 5: Validation

Run unit, integration, API, UI, E2E, auth, database, build, lint, type, security,
and performance verification after each logical change.

## Phase 6: Final Verification

Review file sizes, circular dependencies, workflows, security, performance,
API compatibility, and documentation consistency.
