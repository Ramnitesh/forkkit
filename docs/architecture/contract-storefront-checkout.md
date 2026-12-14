# Storefront Checkout Contract

## User Flow

1. The storefront cart loads tenant modes, delivery settings, prices, and
   customer state.
2. It submits `POST /api/checkout` with tenant, customer, items, mode,
   scheduling, payment, delivery, outlet, membership, wallet, points, and
   coupon inputs.
3. The server takes every item's price and name from the catalog
   (`lib/storefront/storefront-pricing.js`). It answers `409` `item_unavailable` for an item
   the store does not offer, and `400` `invalid_quantity` or
   `variant_combination_unavailable` for a bad quantity or option.
4. It validates customer identity, mode details, scheduling, staff/outlet
   scope, delivery, minimum order, membership, wallet/points, inventory,
   and payment settings.
5. It creates the order and side effects, then returns the order and payment
   instructions used by the UI.

## UI

- Primary entry: `app/t/[slug]/cart/page.js`
- Shared cart/storefront components consume tenant delivery, payment, and
  inventory state.

## API

- Route: `POST /api/checkout`
- Public route with optional customer bearer token.
- Required baseline fields: `tenantSlug`, `customer.phone`,
  non-empty `items`.
- The server enforces canonical normalized phone, tenant suspension,
  available fulfillment mode, and the store's own delivery/payment settings.

Existing machine-readable failures include `otp_required` and
`phone_mismatch`; they must not be changed or reused with different meanings.

Requests are limited per IP and store (see
[API Architecture](../backend/api-architecture.md#request-limits)): `429` with a
`Retry-After` header when over the limit, `503` when it cannot be checked.

## Domain Boundary

`lib/orders/checkout-domain.mjs` now owns the pure checkout fulfillment-mode resolver
and required mode-detail validation:

- Requested supported mode is preserved.
- Unsupported requested mode falls back to pickup when available.
- Delivery mode requires an address.
- Dine-in mode requires a table number.

The route still owns tenant lookup, tenant isolation, pricing, customer
identity, discounts, wallet/points, order persistence, notifications, and
payment response construction.

## Database and Side Effects

Primary tables and data include:

- `tenants`, `customers`, `users`, `outlets`
- `products`, `categories`, `inventory_items`
- `orders`, `order_events`
- `membership_*`, `wallet_*`, `coupon_*`
- customer and owner notifications

Points and wallet debits, the coupon bonus count, the order and the product stock
decrement are one transaction (`lib/storefront/storefront-charge.js`). `POST /api/booking`
does the same for the wallet debit, the booking and its order. A refused debit
answers `400` and saves nothing.

Outside the transaction: the customer record, notifications and the membership
discount calculation. Stock is checked before the transaction and again while it
is taken, so only one of two orders for the last item is accepted; the other
answers `409` `out_of_stock`.

The order records what it took (`productStockDeductions`). Cancelling it, by the
business or the customer, or deleting it while open, returns that stock;
reopening it takes it again.

## Verification

- Unit: fulfillment mode resolution and fallback
- Unit: dine-in table and delivery address validation
- Unit: existing-phone OTP gate, signed-in phone mismatch, and name fallback
- Database: charges, refused debits and rollback
  (`tests/integration/orders/storefront-orders.test.mjs`)
- Remaining: live checkout characterization, OTP identity mismatch, inventory rollback, membership limits, concurrent
  payment, suspended tenant, delivery radius/PIN, and notification behavior
