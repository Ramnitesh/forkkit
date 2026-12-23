# Deploy and operate

Written from the code on 12 Dec 2026; hosting added 14 Dec 2026.

## Render

The app is hosted on Render. Set in its dashboard:

- **Build command:** `npm ci --include=dev --legacy-peer-deps && sh scripts/render-build.sh`
  (keeps Next's build cache between deploys).
- **Build filters, ignored paths:** `docs/**`, `tests/**`, `.github/**`, `**/*.md`,
  so changes to only those do not redeploy.

## Environment variables

Names and formats are in `.env.example`.

| Needed for | Variables | If missing in production |
| --- | --- | --- |
| The app | `DATABASE_URL` or `POSTGRES_URL` | Startup fails |
| Sign-in | `JWT_SECRET` | Startup fails |
| Phone OTP | `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | OTP does not work |
| Online payments | `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_ENVIRONMENT`, `NEXT_PUBLIC_CASHFREE_ENVIRONMENT` | Warns if only partly set |
| Payment webhook | `CASHFREE_WEBHOOK_SECRET` | **Unsigned webhook calls are accepted** |
| Web push | `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` | Warns if only partly set |
| Images | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Warns if only partly set |
| Manual WhatsApp | `HEXATECH_PLATFORM_URL`, `MESSAGING_API_KEY` | Sends fail |
| Cross-origin API use | `CORS_ORIGINS` | Cross-origin calls refused |
| Slow-query log | `SLOW_QUERY_MS` (optional, default 1000, 0 off) | Default used |

`npm run deploy:prepare` runs the migrations and then the demo seed, but the seed only runs when `ALLOW_DEMO_SEED=true`. Leave it `false` except for the deploy that needs to add demo data, then set it back. The seed adds only missing demo tenants, but it also creates `admin@indocia.in` and demo owners with the password `password123` if they are missing, so check those first.

## Deploy order

1. `npm run verify:closeout` and `npm run build`.
2. Back up the database.
3. `node scripts/migrate.mjs status`, then `npm run deploy:prepare`.
4. Start the new version. Read the `[config]` warnings in its log.
5. Check `/api/health`.
6. Do the manual checks in the [regression checklist](../testing/regression-checklist.md)
   for what changed.

Both migration commands use `DATABASE_URL`, so check which database it points at.

`npm run verify:live-gate` is for a disposable **copy** of the database, not the
live one (it needs `ALLOW_LIVE_DATABASE_TESTS=true` and `TEST_DATABASE_URL`).

## Rollback

Redeploy the previous version first. Each migration has a `.down.sql`, but no
command runs it: read it, and run it by hand only if the old version cannot work
with the new schema. See the [rollback plan](../migration/rollback-plan.md).

## Webhook

Cashfree posts to `/api/cashfree/webhook`. It currently checks a signature format
that differs from Cashfree's documented one; see [pending work](../pending-work.md).

## Rotating a secret

| Secret | Effect of changing it |
| --- | --- |
| `JWT_SECRET` | Every signed-in user of every kind must sign in again |
| Cashfree, Cloudinary, messaging keys | Issue the new key at the provider, update the variable, restart, then revoke the old one |
| Web push key pair | Existing push subscriptions stop working; devices must subscribe again |
| Database password | Update the URL and restart |

After a suspected leak, rotate the secret, then check platform audit records and
recent payments, wallet transactions and payouts.

## Errors

A production server records errors in the `error_events` table (migration 0005).
This covers every `Error` passed to `console.error`, uncaught request errors, and
pages that crash in the browser.

```bash
npm run errors          # last 7 days, using DATABASE_URL
npm run errors -- 30    # last 30 days
```

Until the migration is applied, the server warns once and only logs as before.
See [data retention](../security/data-retention.md).

## Slow queries

The log line `[slow-query]` gives the duration and the SQL without its values.
Run the statement with `EXPLAIN (ANALYZE, BUFFERS)` on a copy of the data before
adding an index.
