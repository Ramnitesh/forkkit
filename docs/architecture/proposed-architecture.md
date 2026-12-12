# Proposed Architecture

## Principles

- Preserve existing APIs and business behavior.
- Refactor incrementally by responsibility.
- Keep tenant and outlet isolation mandatory.
- Separate route handling from domain services and data access.
- Keep shared modules genuinely reusable.
- Maintain or improve test coverage.
- Use versioned migrations instead of runtime schema mutation.
- Keep platform-admin authentication separate from tenant/business signup and login.

## Proposed Frontend Boundary

```text
app/<surface>/<feature>/page.*
components/<feature>/<feature-set>/
lib/<feature>/<domain utility>.js
lib/<feature>/<client API or state>.js
components/ui/<generic primitive>.*
```

## Proposed Backend Boundary

```text
app/api/<area>/<resource>/route.js
  -> validation and authorization
  -> lib/<domain>/service.js
  -> lib/<domain>/repository.js
  -> PostgreSQL
```

## Migration Constraints

- No application-wide rewrite.
- No API contract change without approval.
- No database migration without reversible plan.
- No dependency removal without verification.
- No extraction without feature regression tests.
