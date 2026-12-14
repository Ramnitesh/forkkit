# Backend Service Inventory

## Existing Domain Services

The repository organizes domain logic in `lib/`, including:

- Authentication and customer sessions
- Tenant access and modules
- Products and pricing
- Orders and status
- Booking and resource availability
- Inventory and stock movements
- Wallet and membership
- Coupons and rewards
- Notifications and web push
- Payments and invoices
- Staff and outlets
- Partners and commissions
- Platform analytics and audit

## Routes

Route handlers remain in `app/api/`. Complex route handlers need incremental
extraction to domain services and repositories.

## Documentation Requirement

For every extracted service, record:

- Purpose
- Inputs and outputs
- Authorization
- Tenant scope
- Transactions
- External integrations
- Idempotency
- Failure behavior
- Tests
