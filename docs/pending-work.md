# Pending work

The one list of open work. Remove an entry when it lands. The other documents in
`docs/` are plans and audit snapshots; where they disagree with this page, trust
this page and check the code.

Last checked against the code: 12 Dec 2026. Nothing here was checked against a
live database or an external provider.

## Done since the audit

- Node test runner with 70 tests, CI (checks and production build), and a Claude
  Code Stop hook that runs the tests.
- Signup and seed transactions use a dedicated client. No pool-level
  `BEGIN`/`COMMIT` remains in `app/` or `lib/`.
- Production requires `JWT_SECRET`. JWT and password-hash validation hardened.
- Platform admin has its own login, audience, HttpOnly cookie, action
  permissions, rate limits and session revocation (in code; see item 1).
- Exact CORS allowlist, frame denial, request IDs, database health check.
- Versioned migration runner and three migrations.
- Demo seed is opt-in and no longer runs after build.
- One lockfile (`package-lock.json`). No relative import cycles.
- Per-outlet filtering on the orders and products pages.

## Must do

1. **Apply migrations on the live database and verify.** Platform login fails
   closed without `0002`; `0003` provides the cross-instance rate limits. Check
   with `npm run verify:live-gate`. The repository cannot show whether this has
   been done.
2. **Throttle the remaining public mutations.** OTP request, signup, checkout and
   booking have no app-level limit (provider limits not checked). Reuse
   `lib/rate-limit.mjs`. Business and partner login already lock after repeated
   wrong PINs.
3. **Stop schema growth in `ensureSchema()`.** `lib/mongodb.js` was 5,654 lines in
   the improvement plan and is now 6,943. The three migrations cover only the
   ledger, platform sessions and rate limits. Put new changes in `migrations/`,
   then write a baseline migration and remove the runtime calls (57 files under
   `app/api/` still reference `ensureSchema`).
4. **Database-backed integration tests** for signup rollback, session revocation,
   and wallet, coupon, inventory and payout movements.
5. **Validate database, payment and push settings at startup**, as is done for
   `JWT_SECRET`.
6. **Decide what an empty platform permission list means.** It currently grants
   full access (`lib/platform-permissions.js`).

## Should do

7. **Add the pure checks to `npm test`.** `scripts/check-booking-availability.mjs`,
   `check-booking-membership.mjs`, `check-coupons.mjs` and
   `check-order-membership-consent.mjs` pass without a database, but neither CI
   nor the Stop hook runs them.
8. **Add a linter.** There is none. Start with lint only, without formatting, so
   edits to large files do not rewrite them.
9. **Split large files.** 44 are over 1,000 lines (`npm run audit:file-size`). The
   audit only reports. Before turning on `--fail`, make it accept the current
   files and block new ones and growth.
10. **Move business, customer and partner tokens out of `localStorage`.**
11. **Request validation.** Only the platform login routes use
    `parseJsonRequest()` with a schema.
12. **Browser end-to-end tests** for login, cart, checkout, orders and booking.
13. **Performance baselines** (query plans, route p95, Core Web Vitals) before any
    index or caching work.

## Later

14. **Background jobs** for push and WhatsApp messages, then invoices, analytics
    and payouts.
15. Error tracking, slow-query logging and data retention rules.
16. Module ideas not yet built: emailed invoices, server-side invoice PDFs,
    monthly coupon payout caps, email-match fraud checks.

## Practices to adopt from jalkhata

`jalkhata-monorepo` has used Claude Code for longer. Beyond the Stop hook and
this list:

- **Folder `CLAUDE.md` files** recording business rules that must not break, for
  example which lock a money write takes. Start with `app/api/`, then
  `components/pos/` and the storefront.
- **One short document per feature**: what the page is for, decisions taken and a
  "Don't" section, updated in the same change as the code.
- **A deploy runbook** listing environment variables per platform and the order
  of steps.
- **Lint after edits and before commit**, once item 8 is done.
- **A message queue written in the same transaction** as the order or payment,
  sent by a worker, as a model for item 14. A long-running worker needs a
  persistent server, so confirm where Indocia runs first.
- **A launch checklist** of manual checks (real payment, each message template,
  restore from backup). jalkhata's also lists a GST tax invoice for plan
  payments; whether Indocia issues one has not been checked.
