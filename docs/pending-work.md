# Pending work

The one list of open work. Remove an entry when it lands. The other documents in
`docs/` are plans and audit snapshots; where they disagree with this page, trust
this page and check the code.

Last checked against the code: 14 Dec 2026. Nothing here was checked against a
live database or an external provider.

## Progress

6 of 17 items done, 7 partly done, 4 open (23 Dec 2026).

| # | Item | Status |
| --- | --- | --- |
| 1 | Migrations applied on the live database | Open, needs database access (0018 must run before the GST invoicing code) |
| 2 | Request limits on public actions | **Done** |
| 3 | Move schema changes out of `ensureSchema()` | Partly: growth is blocked |
| 4 | Database-backed tests | **Done** (4 bugs found and fixed) |
| 5 | Startup settings check | **Done** |
| 6 | Meaning of an empty permission list | **Done** (kept: full access) |
| 7 | Rule checks in `npm test` | **Done** |
| 8 | Linter | **Done** |
| 9 | Split large files | Partly: growth is blocked |
| 10 | Tokens out of `localStorage` | Partly: cookies in use; old header still accepted |
| 11 | Request validation | Partly: JSON and upload routes done; Cashfree left |
| 12 | Browser end-to-end tests | Partly: `npm run test:e2e`; not in CI |
| 13 | Performance baselines | Partly: slow queries logged; baselines need live data |
| 14 | Background jobs | Open |
| 15 | Error tracking and data retention | Partly: errors recorded; new retention periods need approval |
| 16 | Unbuilt module ideas | Open |
| 17 | GST invoicing follow-ups | Open |

## Known bugs

Deferred until Cashfree is integrated (12 Dec 2026):

- **The payment webhook would refuse Cashfree's real calls.** Cashfree documents a
  base64 signature of timestamp plus body in `x-webhook-signature`; the route
  expects a hex signature of the body alone. One test is marked `todo` in
  `tests/integration/security/security.test.mjs`.
- **With `CASHFREE_WEBHOOK_SECRET` unset, unsigned calls are accepted**, so anyone
  who knows a payment reference can mark that order paid. Refusing them needs the
  signature fixed first, since it changes what the endpoint accepts.

- **`/api/cashfree/orders` trusts the browser.** Only a signed-in owner can call
  it, but the amount comes from the request, and an order is not tied to a store,
  so an owner who knows another order's ID can look it up.

Found by reading checkout:

- **Storefront orders placed before 12 Dec 2026 do not return stock** when
  cancelled: what they took was not recorded. Correct those counts by hand.

## Must do

1. **Apply migrations on the live database and verify.** Platform login fails
   closed without `0002`; `0003` provides the cross-instance request limits; `0004`
   restores the traffic analytics `referrer` column. Check with `node scripts/migrate.mjs status` (see the
   [deploy runbook](deployment/deploy-runbook.md)).
3. **Move schema changes to migrations.** `lib/core/mongodb.js` can no longer grow, so
   new changes go in `migrations/`. Still open: a baseline migration, then
   removing the runtime calls (after item 1).


## Should do

9. **Split large files.** Only `lib/core/mongodb.js` is over 1,000 lines; it waits for
   item 1. CI fails if it grows or a new one appears
   (`scripts/audit/file-size-baseline.json`; after a split, run
   `node scripts/audit/audit-file-size.mjs --update-baseline`).
10. **Move business, customer and partner tokens out of `localStorage`.** See the
    [plan](security/session-cookie-plan.md). Done: the
    phone-verification session is no longer saved, and partners, shoppers and
    businesses use a cookie. Left, a week after release: stop accepting tokens in
    the header.
11. **Request validation.** Public, sign-in and signed-in routes that take JSON
    check field types and sizes (`lib/core/public-body-schemas.mjs`,
    `lib/core/private-body-schemas.mjs`; platform login has its own schema). A new
    body field needs an entry there to be checked. Uploads
    require an image of at most 5 MB in a plain folder of the signed-in store.
    Still open: the Cashfree routes, which wait for that integration.
12. **Browser end-to-end tests.** `npm run test:e2e` covers sign-in, ordering,
    order status, booking, signup, adding a product and partner sign-up (see
    [testing strategy](testing/testing-strategy.md)). Still open: run them in CI;
    cover online payments, membership, coupons, wallet, staff accounts and phone
    screens.
13. **Performance baselines** (query plans, route p95, Core Web Vitals) before any
    index or caching work. Start from the `[slow-query]` log.

## Later

14. **Background jobs** for push and WhatsApp messages, then invoices, analytics
    and payouts.
15. **Data retention.** Errors are now recorded (`npm run errors`, see the
    [runbook](deployment/deploy-runbook.md)). Approve the periods proposed in
    [data retention](security/data-retention.md); those tables keep rows for ever.
16. Module ideas not yet built: emailed invoices,
    monthly coupon payout caps, email-match fraud checks.
17. **GST invoicing follow-ups** (see [GST invoicing](backend/gst-invoicing.md)):
    - The A4 PDF is built (`GET /api/business/invoices/:id/pdf` and the public
      `/api/tenant/:slug/invoice/:id/pdf`). The rupee sign, Latin and Devanagari
      print. Other Indic scripts (Tamil, Bengali ...) would need their Noto font
      added the same way as `lib/printing/pdf-indic.js`. "Share Invoice PDF" on
      the customer page shares the server PDF.
    - Run `scripts/data/backfill-gst-invoices.mjs` on the live database after
      the migration.
    - Have an accountant check the rate hints in `lib/business/gst-presets.js`, the
      printed layouts and the GSTR-1 JSON (import one month into the offline tool).
    - Not built yet: quotations/estimates, recurring invoices, emailed invoices,
      e-invoicing (IRN), period lock after filing, a GSTIN and number series per outlet.

## Decisions

- **A platform admin with an empty permission list keeps full access** (12 Dec
  2026).
- **A partner cannot take a member from another team** (13 Dec 2026). There is
  no admin action to move one; add it if that is needed.
- **Online store prices are final** (23 Dec 2026). Checkout and bookings never add
  GST on top; the invoice backs it out of the price paid. See
  [GST invoicing](backend/gst-invoicing.md).

## Done since the audit

- The platform team page can add and edit members and shows their real access
  and status. A member manager cannot grant more than their own access.
- Only a full-access admin can make, edit, delete or change the role of a
  platform admin.
- Traffic analytics records and reads `referrer` again (migration `0004`).
- Removed four platform subscription actions that called functions deleted when
  subscriptions became features, and the two components only they used.
- Browser tests with Playwright. They found, and fixes landed for, partner
  registration crashing, opening hours following the server's clock, and a
  notification setup race (14 Dec 2026).
- Node test runner, CI (checks and production build), and a Claude Code Stop hook
  that runs lint and tests.
- Signup and seed transactions use a dedicated client.
- Production requires `JWT_SECRET` and a database URL, and warns about
  half-configured integrations. JWT and password-hash validation hardened.
- Platform admin has its own login, audience, HttpOnly cookie, action
  permissions and session revocation (in code; see item 1).
- A business order edit refused for its outlet or staff change no longer takes
  wallet money first.
- A counter booking and its order are saved together, so a failed order no
  longer keeps a table or room.
- Overlapping duplicate-membership clean-ups refund each duplicate once.
- Booking no longer accepts a sold-out room, more units than a slot has left, or
  two simultaneous bookings for the last one. A cancelled booking frees its slot.
  Slots are compared as overlapping windows, stays night by night.
- Request limits on OTP request and verification, signup, checkout and booking
  (`lib/core/public-rate-limit.mjs`). Business and partner login lock after wrong PINs.
- Exact CORS allowlist, frame denial, request IDs, database health check.
- Versioned migration runner and three migrations.
- Database tests (`npm run test:integration`), run in CI.
- Lint for bug-level rules (`npm run lint`), and a file-size check that blocks
  growth.
- A wallet balance and its ledger entry are saved in one transaction, as are a
  coupon bonus and its wallet credit.
- Stock is deducted and restored once per order, with stock and movement saved
  together.
- Slow-query log (`lib/core/db-pool.mjs`); spreadsheet, PDF-capture, image-export and
  QR libraries load when used.
- Security tests for tokens, permissions, cross-store access and the webhook.
- Checkout and booking save the charge and the order in one transaction, so a
  failure leaves nothing charged and no slot held.
- Two orders for the last item in stock can no longer both be accepted.
- Checkout and booking price items from the catalog (`lib/storefront/storefront-pricing.js`)
  and refuse unlisted or unavailable items and bad quantities.
- Cancelling a storefront order, or deleting an open one, returns its product
  stock; reopening takes it again.
- Deploy runbook, API error list and `app/api/CLAUDE.md`.
- Camera barcode scanning on the products page works from `hooks/use-barcode-camera.js`
  again (not yet tried on a real camera).
- Demo seed is opt-in and no longer runs after build.
- One lockfile (`package-lock.json`). No relative import cycles.
- Per-outlet filtering on the orders and products pages.

## Practices to adopt from jalkhata

`jalkhata-monorepo` has used Claude Code for longer. Beyond the Stop hook and
this list:

- **Folder `CLAUDE.md` files** recording business rules that must not break.
  `app/api/` has one; `components/pos/` and the storefront do not.
- **One short document per feature**: what the page is for, decisions taken and a
  "Don't" section, updated in the same change as the code.
- **Platform-specific deploy steps** in the
  [runbook](deployment/deploy-runbook.md), once the host is recorded.
- **Lint before commit**, (lint already runs in the Stop hook and CI).
- **A message queue written in the same transaction** as the order or payment,
  sent by a worker, as a model for item 14. A long-running worker needs a
  persistent server, so confirm where Indocia runs first.
- **A launch checklist** of manual checks (real payment, each message template,
  restore from backup). jalkhata's also lists a GST tax invoice for plan
  payments; whether Indocia issues one has not been checked. (The new GST
  invoicing is for a business's sales to its own customers, not for Indocia's
  plan payments.)
