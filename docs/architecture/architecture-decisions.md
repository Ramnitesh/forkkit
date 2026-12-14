# Architecture Decision Records

## ADR-001: PostgreSQL as the system of record

Status: Existing.

Use PostgreSQL through `pg` for tenant, order, customer, financial, inventory,
booking, and integration state. Preserve tenant scoping and transactions.

## ADR-002: Custom JWT authentication

Status: Existing but security review open.

Preserve API compatibility while evaluating cookie/session migration.
Production must not rely on the development secret fallback.

## ADR-003: Runtime schema bootstrap

Status: Technical debt.

Replace repeated `ensureSchema()` runtime behavior with deployment migrations
after compatibility review.

## ADR-004: App Router modular routes

Status: Existing.

Keep Next.js route organization but extract monolithic route handlers and
domain logic incrementally.

## ADR-005: No source restructuring before approval

Status: Superseded on 12 Dec 2026. Implementation has started.

The audit was documentation-only and required approval before any source or
folder change. That gate no longer applies. Still in force: structural changes
are small and reversible, and a change to an API contract or database behavior
needs explicit approval.
