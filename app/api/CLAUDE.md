# API rules that must not break

## Who is calling

| Audience | Helper | Never |
| --- | --- | --- |
| Business dashboard | `requireAuth`, `requirePermission`, `requireModule` (`_lib/auth.js`) | accept a platform, customer or partner token |
| Customer | `_lib/customer-auth.js` | trust a customer id sent in the body |
| Partner | `_lib/partner-auth.js` | share a business helper |
| Platform admin | platform audience and its HttpOnly cookie | accept a bearer token from `localStorage` |

Business, partner and customer sessions are HttpOnly cookies
(`lib/auth/session-cookies.mjs`). Read the token with `businessSessionToken()`,
`sessionToken()` (partner) or `customerSessionToken()`, which refuse a
cookie-signed write from another origin. The dashboard asks for its cookie with
`Authorization: Bearer cookie`; there is one customer cookie per store, picked
by the `X-Store-Slug` header.

A public route that resolves a store calls `tenantSuspendedGuard` (`_lib/tenant-guard.js`).

## Tenant and outlet

- Every read and write by id also filters on `"tenantId"`, taken from the token,
  never from the body. Another store's record answers 404, not 403.
- Staff see only their own assigned orders: check `staffScopeAllowsRecord()` on
  detail, update and delete, not only on the list.
- Check an outlet id with `validateOutletForWrite()` before writing it.

## Money and stock

- Use `withTransaction()` or `inTransaction()` (`lib/core/transaction.mjs`). Never
  `BEGIN` on the pool: each query can take a different connection.
- Wallet balances change only through `applyWalletTransaction()`, which guards the
  balance inside the `UPDATE` and writes the ledger row in the same transaction.
- Stock changes only through `lib/orders/inventory.js`. It locks the item row, and takes
  a per-order advisory lock so one order is deducted or restored once.
- A coupon's "paid" mark and its wallet credit commit together
  (`lib/growth/coupon-bonus.js`).
- Payout batches claim commissions with a status guard; reversals lock the row.
- Checkout and booking take money only inside `chargeAndRecord()`
  (`lib/storefront/storefront-charge.js`), with the order. Add new charges there, never
  before the order is saved.
- Booking availability is checked again inside that transaction, under a
  per-store lock (`recheckBookingAvailability()` in `lib/bookings/booking-availability.js`).
- Product stock follows order status through `syncProductStockForOrder()`; call it
  from any new path that changes a status. A storefront order holds its stock
  until cancelled; one entered by the business holds it while completed.

## Prices

Public routes take prices and names from the catalog (`lib/storefront/storefront-pricing.js`).
Never save or total a price sent by a shopper. Staff routes may set prices.

## Public actions

Anything an anonymous caller can repeat at a cost (SMS, new rows) starts with
`publicLimitResponse()` (`_lib/public-limit.js`).

## Contracts

Changing a response shape, status code, accepted request or database behaviour
needs approval first (`docs/architecture/architecture-decisions.md`).
`tests/integration/` covers the rules above: `npm run test:integration`.
