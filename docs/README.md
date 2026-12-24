# Indocia Audit Documentation

This documentation package captures the read-only architecture, security,
performance, testing, migration, and deployment audit of the Indocia application.

It is a snapshot from that audit: check the code before relying on a status.
Recommendations marked proposed or pending require evidence or approval before
implementation.

## Start here

- [Pending work](pending-work.md): the one list of open work
- [Module plan](module-plan.md): wallet, staff, outlets, inventory and coupons
- [Web push notifications](web-push-notifications.md)
- [Release test checklist](testing/release-test-checklist.md): manual checks before release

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
- [API errors](backend/error-codes.md)
- [Database architecture](backend/database-architecture.md)
- [Fingerprint attendance](backend/biometric-attendance.md)
- [GST invoicing](backend/gst-invoicing.md)
- [API architecture](backend/api-architecture.md)
- [Current folder structure](folder-structure/current-folder-structure.md)
- [Optimized folder structure](folder-structure/optimized-folder-structure.md)

## Security and performance

- [Security audit](security/security-audit.md)
- [Data retention](security/data-retention.md)
- [Plan: sign-in tokens to cookies](security/session-cookie-plan.md)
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
- [Deploy and operate](deployment/deploy-runbook.md): variables, deploy order, rollback, secrets

## Implementation Status

See [Pending work](pending-work.md) for what is done and what is open.
