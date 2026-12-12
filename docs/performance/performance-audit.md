# Performance Audit

## Scope

Frontend bundle/load behavior, route rendering, API query behavior, PostgreSQL
pooling, connection usage, schema runtime cost, image/media delivery, and
background work.

## Verified Baseline

- Production `npm run build` completed successfully.
- Build compiled successfully and generated 336 static pages.
- The application build produced no build failure, but no route-level bundle
  size or runtime p95 measurements were provided.

## Database Optimization Opportunities

A separate database optimization plan is maintained in
`docs/performance/database-optimization-plan.md`.

The highest-value database work is:

1. Remove runtime `ensureSchema()` work after deployment migrations.
2. Capture `pg_stat_statements` and `EXPLAIN (ANALYZE, BUFFERS)` evidence.
3. Review composite tenant/outlet/status/date indexes.
4. Move high-volume text timestamps to typed PostgreSQL timestamps.
5. Paginate JSON-heavy and append-only list queries.
6. Add transaction-safe financial mutations and duplicate-proof uniqueness.

No performance improvement should be reported as measured until route, database,
and browser baselines are captured.

## High-Priority Findings

1. Oversized client files such as POS, cart, orders, and booking pages.
2. Runtime `ensureSchema()` invoked across many routes and domain libraries.
3. Heavy SQL list/detail handlers with JSON, lateral joins, and aggregates.
4. Dashboard pages with many independent fetch/useEffect calls.
5. No checked-in JavaScript test/performance runner configuration.
6. Database growth in activity, notifications, events, visits, wallet,
   inventory, and partner records.

## Measurements Still Required

- Route bundle sizes
- Browser LCP/INP/CLS
- API p50/p95/p99
- Database query plans and index usage
- Pool saturation
- Cold-start and deployment latency
- Memory and CPU under representative tenant data

## Telemetry Status

- The public health route now performs a real `SELECT 1` database probe and
  returns `503` with `database.status = degraded` on failure.
- PostgreSQL pool counters are available through `getDbRuntimeMetrics()`:
  initialized state, total/idle/waiting connections, and configured maximum.
- Runtime metrics remain backend/operations telemetry and must not expose
  tenant or query data.
