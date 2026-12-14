# Backend Architecture

## Existing Layers

- Route handlers under `app/api/`
- Shared auth/response/tenant helpers
- Domain helpers under `lib/`
- PostgreSQL pool and schema in `lib/core/mongodb.js`
- External integrations represented in domain modules

## Recommended Separation

1. Route: request parsing, authorization, response
2. Service: business workflow and invariants
3. Repository: tenant-scoped SQL and transactions
4. Integration: external API adapters
5. Job: async notification, webhook, and reporting work

## Required Invariants

- Every tenant data operation has tenant scope.
- Financial mutations use transactions and idempotency.
- Public mutation requests are validated and rate-limited.
- External callbacks are signature-verified and replay-safe.
- API response formats remain backward-compatible.
- Platform-admin routes use a separate platform authentication/session boundary.
