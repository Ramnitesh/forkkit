# Performance Optimization Recommendations

## Immediate

1. Remove runtime schema/bootstrap work after migration adoption.
2. Paginate order, activity, customer, and platform lists.
3. Profile and index actual slow queries.
4. Parallelize independent dashboard fetches or replace with one server read model.
5. Debounce search and cancel stale requests.
6. Add loading, empty, and error boundaries to expensive screens.

## Frontend

1. Dynamically import charts, QR, spreadsheets, PDF, and image utilities.
2. Split monolithic POS/cart/order pages into route-level feature chunks.
3. Virtualize large tables/lists.
4. Audit repeated client fetches and render loops.
5. Add responsive image sizes and bounded remote image dimensions.

## Backend

1. Remove unnecessary JSON payload fields.
2. Use cursor pagination for append-only event lists.
3. Measure `EXPLAIN (ANALYZE, BUFFERS)` for top queries.
4. Add caching only for stable tenant/configuration reads with explicit invalidation.
5. Move notification, WhatsApp, invoice, analytics, and payout work to jobs.

## Validation

Capture before/after data for:

- Route bundle bytes
- Browser Core Web Vitals
- API p95/p99
- SQL plan timing
- Pool wait time
- Memory and CPU
- Static generation/build time
