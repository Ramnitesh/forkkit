# Database Architecture

## Database

PostgreSQL through `pg`, exposed by `getDb()` in `lib/core/mongodb.js`.

## Schema Pattern

- Text UUID primary keys
- CamelCase quoted PostgreSQL columns
- JSONB for configurable/blobby values
- Tenant IDs for tenant isolation
- Outlet IDs for outlet scope
- Idempotency and unique constraints on sensitive workflows

## Schema Evolution

Current schema evolution uses `ensureSchema()` with table/column/index creation
and backfills. This should be replaced or constrained by versioned migrations.

## Data Integrity

Financial and inventory workflows use transactions and, where applicable,
row locks. Signup and seed flows require correction or migration to dedicated
client transactions.

## Optimization Plan

See [Database Optimization Plan](../performance/database-optimization-plan.md)
for index, query, timestamp, JSONB, pagination, pool, archival, migration, and
verification recommendations.

Schema/query changes must be reviewed with API serializers and UI callers.
See [Cross-Layer Contracts](../architecture/cross-layer-contracts.md).
