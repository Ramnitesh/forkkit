# Database Optimization Plan

## Purpose

Identify safe and approved ways to optimize PostgreSQL performance,
scalability, and maintainability without changing existing API behavior or
business logic.

## Scope

Database pool configuration, PostgreSQL schema, indexes, query patterns,
transactions, JSONB usage, migration execution, tenant isolation, and
high-volume operational data.

## Current Database Architecture

- PostgreSQL through `pg`
- Pool maximum size: 10
- Pool idle timeout: 30 seconds
- Connection timeout: 10 seconds
- Runtime schema bootstrap through `ensureSchema()`
- Text UUID primary keys
- CamelCase quoted columns
- JSONB for customer snapshots, items, settings, payments, and domain payloads
- Tenant IDs used for tenant-scoped data
- Outlet IDs used on outlet-scoped orders, products, resources, and inventory

## Priority 0: Safety and correctness

### 1. Migrate from runtime schema bootstrap

`ensureSchema()` currently creates tables, renames columns, merges duplicate
columns, backfills data, and creates indexes. It is called by many route handlers
and domain modules.

Recommended:

- Move schema changes to versioned deployment migrations.
- Run migrations once before application traffic begins.
- Stop invoking `ensureSchema()` from API routes.
- Retain only a startup compatibility check, not schema mutations.
- Keep destructive migrations behind explicit reviewed down/rollback plans.

Expected benefit:

- Faster cold starts
- No migration race between application instances
- Predictable deployment behavior

Risk:

- Upgraded databases may depend on runtime backfills.
- Every migration must be proven from old and fresh database states.

### 2. Fix transaction boundaries

Several signup and seed paths call `BEGIN`/`COMMIT` directly on `pg.Pool`.
A pool call does not guarantee the same connection for every statement.

Recommended:

- Acquire a dedicated client with `db.connect()`.
- Run `BEGIN`, mutations, `COMMIT`, and `ROLLBACK` on that client.
- Always release the client in `finally`.
- Add integration tests that force an insert failure.

## Priority 1: Index and query optimization

### 3. Establish query evidence

Before adding indexes, enable or collect:

- `pg_stat_statements`
- Slow-query logs
- Query duration per route
- Active/idle pool connections
- Pool wait time
- Pool total/idle/waiting and configured maximum via runtime metrics
- Query plans for order, dashboard, invoice, event, and analytics routes

Baseline representative operations:

- Tenant order list by outlet/status/date/search
- Staff-scoped order list
- Customer order history
- Invoice list
- Dashboard aggregates
- Booking availability
- Inventory movements
- Activity/event lists
- Platform analytics

### 4. Review composite indexes

The existing schema already includes several tenant composite indexes. The next
step is to verify and complete them from real query predicates:

Recommended candidates, subject to measured query plans:

```sql
-- Orders
CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_tenant_outlet_created_idx
  ON orders ("tenantId", "outletId", "createdAt" DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_tenant_status_created_idx
  ON orders ("tenantId", status, "createdAt" DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_tenant_assigned_created_idx
  ON orders ("tenantId", "assignedStaffId", "createdAt" DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_customer_created_idx
  ON orders ("tenantId", "customerId", "createdAt" DESC);

-- High-volume append-only records
CREATE INDEX CONCURRENTLY IF NOT EXISTS order_events_order_created_idx
  ON order_events ("orderId", "createdAt" DESC);
```

Do not add all candidates automatically. Use duplicate-index review,
write-frequency review, and actual workload evidence first.

### 5. Remove or replace `SELECT *`

Several large route outputs select full orders or domain rows. JSON-heavy
payloads include:

- `customer`
- `items`
- `payments`
- `membershipItems`
- `paidItems`
- `productStockDeductions`

Recommended:

- Define list projections separately from detail projections.
- Do not return payment internals or membership snapshots to list screens when
  they are not displayed.
- Keep detail projection comprehensive.
- Avoid transmitting JSONB fields in high-volume list pagination.

### 6. Add cursor pagination

Cursor pagination is recommended for append-only or frequently large lists:

- Orders
- Order events
- Activity events
- Storefront visits
- Notifications
- Wallet transactions
- Stock movements
- Partner commissions/payout history

Use `(createdAt, id)` or an equivalent stable key. Preserve existing API
pagination contracts until a versioned compatibility change is approved.

## Priority 2: Type and storage improvements

### 7. Convert text timestamps selectively

Several columns are currently text, including:

- `orders.createdAt`
- `orders.scheduledAt`
- Many similar domain and event timestamps

Benefits of typed `TIMESTAMPTZ` or `TIMESTAMP` columns:

- Native comparisons and sorting
- Date indexes
- Fewer application-side parsing rules
- Correct time-zone behavior

Constraints:

- Existing values have multiple shapes.
- Naive and offset-bearing values need a documented parsing policy.
- A major backfill may require dual-read/dual-write compatibility.
- Public API response strings must remain unchanged unless explicitly approved.

Recommended migration sequence:

1. Add a new timestamp column.
2. Backfill and validate values.
3. Dual-write during compatibility period.
4. Switch reads.
5. Remove old text column only after verification.

### 8. Review JSONB boundaries

JSONB is useful for optional configuration, but frequently filtered or
aggregated fields should be normalized columns.

Review:

- Order status, mode, customer ID, staff ID, outlet ID, payment status
- Customer phone/name where used for indexed search
- Product category and slug
- Booking schedule/resource fields
- Frequently filtered analytics fields

GIN indexes may help only for genuinely JSON-contained lookup patterns.
Do not add a broad GIN index before confirming `?`, `@>`, or containment usage.

## Priority 3: Scalability

### 9. Add pool observability and workload sizing

Current pool maximum: 10.

Before changing the pool size:

- Record per-process pool size
- Count active application instances
- Compare database CPU/memory
- Measure pool wait and PostgreSQL connection count
- Account for serverless or multi-process deployments

The pool may need lowering, not just raising, if each replica consumes too
many connections.

### 10. Separate heavy operational reads

Recommended for high-growth features:

- Dashboard aggregate read models or materialized rollups
- Daily/monthly analytics tables
- Background aggregation jobs
- Read-only replicas for analytics if scale and cloud provider support it

Do not cache or precompute financial totals without:

- Explicit invalidation rules
- A source-of-truth strategy
- Reconciliation
- Idempotent rebuild

### 11. Retention and archival

Define policy before data growth creates a crisis:

- Platform traffic events
- Storefront visits
- Tenant activity events
- Order events
- Customer auth events
- Notifications
- Audit logs
- Partner and commission history

Possible tools:

- Partitioned tables
- Scheduled archival
- Summary tables
- Export then delete

Any deletion policy must preserve accounting, audit, tax, and customer-order
history requirements.

## Priority 4: Safe execution workflow

### Step 1: Baseline

- Enable `pg_stat_statements`.
- Capture slow routes and SQL.
- Capture table sizes and index usage.
- Capture pool wait, CPU, memory, and connections.

### Step 2: Low-risk database work

- Add missing indexes only from evidence.
- Add pagination/cursor support in list APIs.
- Remove repeated runtime migration calls.
- Improve list/detail projections.

### Step 3: Migration work

- Version schema migrations.
- Dual-read/dual-write timestamp changes.
- Re-run migration on copy, fresh database, and upgraded database.
- Document rollback and verification.

### Step 4: Verify

Compare:

- API response shape
- Query duration
- Page payload size
- Index usage
- Transaction success/failure
- Tenant isolation
- Financial row counts
- Build and deployment behavior

## Risks and non-goals

- No physical data migration without documented approval.
- No API contract change.
- No claimed performance improvement before measurement.
- No automatic JSONB-to-column conversion for every field.
- No read replica or partitioning recommendation until growth thresholds exist.
