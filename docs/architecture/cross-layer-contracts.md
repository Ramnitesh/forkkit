# Cross-Layer Contracts: UI, APIs, and Database

## Purpose

Define how frontend/UI, backend APIs, domain services, and PostgreSQL stay
consistent during development and future optimization.

## Scope

Applies to all application surfaces:

- Marketing and tenant storefront
- Business dashboard and POS
- Platform administration
- Partner portal
- Customer account
- Public, private, and webhook APIs
- PostgreSQL schema and migrations

## Current State

The codebase already has shared frontend components, API route handlers,
authorization helpers, domain libraries, and PostgreSQL schema code. Existing
documentation requires preservation of API contracts and database behavior,
but does not yet maintain a complete feature-by-feature UI → API → service →
database mapping.

Therefore, cross-layer alignment is a required architecture and testing
practice, not a claim that every existing flow has already been traced and
verified.

## Contract Chain

For each feature, document and test the complete path:

```text
UI page/component
  -> client API call / server action
  -> API route, auth, permission and validation
  -> domain service
  -> repository/query and transaction
  -> PostgreSQL tables, constraints and indexes
  -> API response mapping
  -> UI rendering and user-visible errors
```

## Feature Contract Record

Each feature contract should include:

| Contract element | Record |
| --- | --- |
| User flow | Entry page, actions, success/error states |
| UI | Page/component and state owner |
| API | Route/method, query/body shape, response/status/error codes |
| Access | Role, permission, module, tenant and outlet rules |
| Service | Business invariants and side effects |
| Database | Tables, columns, constraints, indexes, transaction boundary |
| Integrations | Payment, OTP, notifications, file storage, webhooks |
| Compatibility | Existing behavior and clients that depend on the contract |
| Verification | Unit, integration, API regression, UI/E2E checks |

## Change Synchronization Rules

1. A schema change requires an explicit migration and a review of every
   repository query and API serializer that reads or writes the changed data.
2. An API request/response change requires a search for every client call,
   form, page, integration, and regression test that consumes it.
3. A UI behavior change must confirm backend validation and authorization
   enforce the same rule; frontend visibility is not an authorization boundary.
4. An optimization must preserve the response contract unless a separately
   approved API version/change is documented.
5. Additive database changes should use expand → backfill → switch reads →
   contract/remove only after compatibility is verified.
6. Every tenant-scoped operation must preserve tenant scope. Outlet-scoped
   behavior must also preserve the selected outlet rules.
7. Financial, inventory, booking, and permission changes require transaction,
   idempotency, and concurrent-request checks.
8. External callbacks and background jobs must be checked for retry,
   idempotency, and duplicate delivery behavior.
9. Update the contract record, API docs, database docs, and UI docs in the same
   change as the implementation when a behavior is intentionally changed.
10. Do not mark a flow synchronized until the complete path has been tested.

## Verification Gates

### Before changes

- Identify all UI callers and route consumers.
- Record current request, response, error, and database behavior.
- Capture relevant role/permission and tenant/outlet rules.
- Establish baseline tests or add characterization tests.

### During changes

- Keep changes small and feature-scoped.
- Run domain/unit tests and database migration tests.
- Check API contract compatibility.
- Verify loading, empty, error, and success UI states.

### After changes

- Run API regression and UI/E2E tests for the affected flow.
- Run authorization and cross-tenant tests.
- Verify schema constraints and transaction semantics.
- Compare response shapes and key business outcomes with baseline.
- Update this documentation and the regression checklist.

## Initial High-Priority Contract Traces

These are recommended first; they are not yet fully traced by this document:

1. Tenant signup → signup APIs → tenant/user/catalog tables
2. Business login and [platform-admin login](/P:/source/hexatech/indocia/docs/architecture/contract-platform-admin-login.md) → auth APIs → users and session handling
3. Storefront catalog → public tenant/product APIs → products/categories
4. [Checkout](/P:/source/hexatech/indocia/docs/architecture/contract-storefront-checkout.md) → checkout API → orders/customer/wallet/stock/payment records
5. Booking → booking API → orders/bookings/resources/staff availability
6. Business order updates → order APIs → orders/invoices/wallet/membership/
   coupons/inventory/notifications
7. Customer account → customer APIs → customers/orders/wallet/returns
8. Platform plans/features → platform APIs → subscription/features tables
9. Partner referral and payout → partner APIs → referral/commission/payout
   tables

## Limitations

- This is a process and contract standard; it is not a completed full-flow
  inventory.
- Runtime API and database performance measurements remain separate deliverables.
- Existing API behavior must not be changed without approval.
