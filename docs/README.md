# Indocia Audit Documentation

This documentation package captures the read-only architecture, security,
performance, testing, migration, and deployment audit of the Indocia application.

Source changes are not authorized until the migration plan is reviewed and
approved. Recommendations marked proposed or pending require evidence or
approval before implementation.

## Architecture

- [Current improvement plan](application-improvement-plan.md)
- [Current architecture](architecture/current-architecture.md)
- [Proposed architecture](architecture/proposed-architecture.md)
- [Frontend architecture](architecture/frontend-architecture.md)
- [Backend architecture](architecture/backend-architecture.md)
- [Architecture decisions](architecture/architecture-decisions.md)
- [Cross-layer contracts](architecture/cross-layer-contracts.md)
- [Reusability audit](architecture/reusability-audit.md)
- [File-size audit](architecture/file-size-audit.md)
- [Dependency mapping](architecture/dependency-mapping.md)

## Frontend and backend inventories

- [Reusable components](components/reusable-components.md)
- [Backend services](backend/services-documentation.md)
- [Database architecture](backend/database-architecture.md)
- [API architecture](backend/api-architecture.md)
- [Current folder structure](folder-structure/current-folder-structure.md)
- [Optimized folder structure](folder-structure/optimized-folder-structure.md)

## Security and performance

- [Security audit](security/security-audit.md)
- [Security recommendations](security/security-recommendations.md)
- [Security best practices](security/security-best-practices.md)
- [Performance audit](performance/performance-audit.md)
- [Optimization recommendations](performance/optimization-recommendations.md)
- [Database optimization plan](performance/database-optimization-plan.md)

## Delivery

- [Migration plan](migration/migration-plan.md)
- [Full-app refactor execution plan](migration/full-app-refactor-execution-plan.md)
- [Schema migration inventory](migration/schema-inventory.md)
- [Rollback plan](migration/rollback-plan.md)
- [Testing strategy](testing/testing-strategy.md)
- [Regression checklist](testing/regression-checklist.md)
- [Deployment architecture](deployment/deployment-architecture.md)

## Implementation Status

The implementation currently has verified local boundaries for:

- Transaction and authentication hardening
- Dedicated platform-admin login, audience, permissions, cookie session, OTP
  recipient gating, PostgreSQL distributed auth rate limits, and database-backed `jti`
  logout revocation
- Migration ledger and deployment prepare command
- API route inventory and shared request/platform/checkout domain boundaries
- Abort-aware platform request handling
- CORS, framing, health, pool, request-ID, and release metadata
- File-size/dependency reports and CI closeout

Open verification and implementation items include:

- Live PostgreSQL, OTP, payment, webhook, and browser E2E tests
- Runtime migration bootstrap removal and live schema adoption
- Live platform-session migration adoption and revocation integration
- Split of the 43-file hard-limit baseline
- Route p95, SQL plans, browser Core Web Vitals, and measured performance gains
