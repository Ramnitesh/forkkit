# PostgreSQL Schema and Migration Inventory

## Purpose

Record the current schema surface and data-changing bootstrap operations in
`lib/core/mongodb.js` before extracting them into versioned migrations.

## Audit Scope and Confidence

- Source reviewed: `lib/core/mongodb.js`
- 47 `CREATE TABLE IF NOT EXISTS` declarations were found.
- Additional schema changes use helper-generated `ALTER TABLE` statements,
  conditional renames, index creation, and data backfills.
- This is a source inventory, not a live database schema diff. The deployed
  database may contain legacy objects or drift that is not represented by the
  current source.

## Tables by Domain

### Tenants, catalog, orders, and booking

- `tenants`
- `customers`
- `categories`
- `products`
- `users`
- `orders`
- `order_token_counters`
- `resources`
- `outlets`
- `bookings`
- `booking_resources`
- `return_requests`
- `order_events`

### Team and operations

- `staff_shifts`
- `staff_attendance`
- `attendance_devices`
- `attendance_punches`
- `inventory_items`
- `stock_movements`

### Customer wallet and membership

- `membership_tiers`
- `wallet_transactions`
- `wallet_topup_requests`
- `membership_plans`
- `membership_groups`
- `customer_memberships`
- `membership_usages`
- `membership_group_members`

### Coupons and feature entitlements

- `coupon_programs`
- `customer_coupons`
- `coupon_codes`
- `features`
- `feature_activations`
- `feature_payment_requests`

### Subscription billing

- `subscription_plans`
- `subscriptions`
- `subscription_payment_requests`

### Platform operations and event data

- `platform_audit_log`
- `platform_traffic_events`
- `tenant_activity_events`
- `platform_followups`
- `customer_auth_events`
- `storefront_visits`

### Invoices and messaging

- `invoices`
- `whatsapp_messages`

### Partner operations

- `partner_accounts`
- `merchant_referrals`
- `commissions`
- `payouts`
- `partner_commission_settings`

## Identified Data/Schema Migration Operations

The following named operations are embedded in schema bootstrap and must be
versioned with preconditions, idempotency, and verification:

| Operation | Area | Migration concern |
| --- | --- | --- |
| `migrateReferralTablesToCoupons` | Referral/coupon rename and row transfer | Both old and new tables may exist; preserve rows and constraints |
| `migrateSubscriptionPlanIds` | Subscription plan key conversion | Rewrites primary/foreign-key relationships |
| `migrateResourcesFeatureIntoBookings` | Feature entitlement rename/merge | Preserve existing enabled feature state |
| `migrateStorefrontProSplit` | Feature entitlement split | Preserve activation and plan feature behavior |
| `migratePlanFeatureCopy` | Plan feature state | Avoid overwriting admin changes or tenant-specific state |
| `backfillProductSlugs` / `migrateProductSlugs` | Product URL slugs | Must preserve existing links and resolve collisions |
| `backfillBookings` | Legacy bookings stored as order rows | Must preserve order IDs, customer links, resources, and booking state |
| customer source backfill | Customer rows | Fills missing source values; establish intended legacy default |
| user PIN/phone backfills | User login data | Preserve account access and uniqueness |
| order payment-source repair | Order settlement state | Financial meaning must remain unchanged |
| wallet transaction cleanup/backfill | Wallet ledger | Reconcile ledger against balances before mutation |
| tenant feature/module backfills | Tenant settings and entitlements | Must preserve plan/admin choices and avoid reset-on-deploy |

This list is not a substitute for reviewing every `UPDATE`, `ALTER TABLE`,
`CREATE INDEX`, table/column rename helper, and called backfill. Each operation
must be assigned a migration identifier before runtime bootstrap is removed.

## Required Migration Design

### Versioning and execution

- Keep ordered SQL migrations in a dedicated `migrations/` directory.
- Record applied migration ID, checksum, start/completion time, and result.
- Execute migrations from a deployment command, not from API requests.
- Use a PostgreSQL advisory lock so only one deploy migrates a database at once.
- Run transactional migrations in dedicated clients.
- Run `CREATE INDEX CONCURRENTLY` outside transactions when required by
  PostgreSQL.
- Fail deployment on an unknown checksum or a failed migration; never silently
  mark it applied.

### Fresh database

1. Apply a baseline schema migration in dependency order.
2. Apply indexes and constraints.
3. Apply static reference/plan data separately from demo tenant seed data.
4. Run schema and invariant checks before application traffic.

### Existing database

1. Take a verified backup and record schema/table counts.
2. Compare live schema against expected current schema and identify drift.
3. Adopt current schema with a reviewed baseline/adoption procedure; do not
   replay old migrations blindly against pre-existing data.
4. Apply additive compatibility migrations.
5. Backfill in bounded batches where tables may be large.
6. Validate row counts, uniqueness, foreign keys, financial totals, and
   representative API behavior.
7. Remove runtime bootstrap only after rollout compatibility is proven.

### Rollback

- Prefer forward corrective migrations for data transforms.
- Provide down migrations only when data can be restored without loss.
- Never drop old columns/tables in the same deployment that first switches
  application reads.
- Preserve a backup/restore point and a release-compatible application version.

## Pre-Implementation Gates

Do not implement the runner or remove `ensureSchema()` until:

- Every DDL and data mutation in `ensureSchema()` is classified.
- A fresh-database migration reproduces current required schema.
- Existing production-like database adoption is tested on a copy.
- Seed data is separated from schema migration.
- Migration transaction behavior and advisory lock behavior are tested.
- Rollback and recovery are reviewed.

## Next Implementation Slice

1. Produce a complete live-schema diff from a non-production database copy.
2. Classify bootstrap operations as schema, data migration, seed, or repair.
3. Create versioned baseline/adoption migration artifacts.
4. Add a migration runner and migration status command.
5. Move one low-risk additive schema change first and verify both fresh and
   upgraded database paths.

No schema migration has been applied by this inventory.
