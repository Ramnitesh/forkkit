# Deployment Architecture

## Existing Configuration

- Next.js standalone deployment output
- PostgreSQL configured through `DATABASE_URL` or `POSTGRES_URL`
- Custom JWT, Supabase OTP, Cloudinary, web push, Cashfree, WhatsApp, and
  Google/Clarity integrations
- PWA and tenant subdomain middleware
- Demo seed is opt-in and no longer runs as a `postbuild` hook

## Required Deployment Improvements

1. Run migrations as an explicit deployment step, before application traffic.
2. Validate required environment variables before server startup.
3. Remove or isolate postbuild demo seeding from production.
4. Use an exact CORS origin allowlist.
5. Add health/readiness endpoints and database/pool metrics.
6. Record deployment version and migration history.
7. Define rollback for both application and database artifacts.

## Deployment Sequence

1. Build the application without database seeding.
2. Run `npm run deploy:prepare` to apply versioned migrations before traffic.
3. Verify migration status and health.
4. Start or shift traffic only after migration and health checks pass.
5. Run `npm run seed` only in an approved disposable/local environment with
   `ALLOW_DEMO_SEED=true`.

`postbuild` no longer mutates the database. The seed command is fail-closed
unless `ALLOW_DEMO_SEED=true` is explicitly set.

## Deployment Metadata

- `/api/health` includes non-secret `deployment.environment`,
  `deployment.release`, and `deployment.sha`.
- Providers may set `RELEASE_ID`/`RELEASE_SHA`; GIT/VERCEL/RAILWAY commit
  fallbacks are recognized.
- No database URL, JWT, payment, OTP, or integration secret is serialized in
  health metadata.
