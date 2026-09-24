# Indocia Module Expansion — Implementation Plan

Covers: Customer Wallet, Teams & Staff, Staff Management, Multi-Outlet,
Customer Login, Invoices, Resources, Inventory, Modular Billing.

## STATUS (updated 2026-09-22)

- Phase 0 (catalog + customer entity): **DONE**
- Phase 1 (customer login & profile): **DONE**
- Phase 2 (wallet, loyalty, membership): **DONE**
- Phase 3 (invoices): **DONE**
- Phase 4 (teams & staff + staff management): **DONE**
- Phase 5 (multi-outlet): **DONE** — outlets table + outletId scoping on
  products/categories/orders/resources/customers/users/inventory; outlets
  API + dashboard page; storefront selector; checkout + availability wiring;
  plan allowance Business=1 / Growth=unlimited (`lib/outlets.js`).
- Phase 6 (resources): **DONE**
- Phase 7 (inventory): **DONE** — inventory_items + stock_movements;
  auto-deduct on completion / restore on cancel (`lib/inventory.js`);
  inventory API + dashboard page; dashboard alerts.
- Phase 8 (modular billing/gating): **DONE** — `requireModule()` in
  `app/api/_lib/auth.js` (403 + upgradeRequired); plan features seeded with
  module lists; `syncTenantModules()` on subscription change;
  `/business/me` returns planSlug + enabledModules (authoritative nav
  gating); subscription page module matrix with upgrade CTAs; nav Upgrade
  chips for locked modules.

Remaining ideas (not in original scope): per-outlet filters on the
orders/products dashboard pages, real email delivery for invoices,
server-side invoice PDFs.

Verified against the current codebase:

- **DB**: PostgreSQL via `pg` pool (`lib/mongodb.js`). All schema lives in
  `ensureSchema()` — idempotent `CREATE TABLE IF NOT EXISTS` +
  `addColumnIfMissing` + `renameColumnIfNeeded`. New modules must follow this
  pattern (no migration tool exists).
- **IDs / columns**: text UUIDs (`crypto.randomUUID()` / `uuid`), camelCase
  quoted columns (`"tenantId"`, `"createdAt"`), jsonb for blobs.
- **Auth**: custom HS256 JWT (`lib/auth.js`), `requireAuth(request, roles)`
  from `app/api/_lib/auth.js`. Business roles today: `owner`, `manager`,
  `super_admin`. Token + user in localStorage (`indocia-token` /
  `indocia-user`).
- **Customer identity**: phone OTP already exists via Supabase
  (`@hexatech-dev/shared` — `requestPhoneOtp` / `verifyPhoneOtp`) used by
  `app/api/(public)/auth/otp/*` and signup. Customers do **not** currently
  exist as DB entities; orders store `customer jsonb` only.
- **API layout**: route handlers under `app/api/(public)/...` and
  `app/api/(private)/business/...` using `json()` / `err()` helpers.
- **UI**: Next 15 App Router, shadcn (`components/ui`), zustand
  (`lib/tenant-store.js`), sonner, lucide, tailwind. Storefront under
  `app/t/[slug]`, dashboard under `app/business`.
- **Subscriptions**: `lib/subscription.js` with Free/Business/Growth plans
  (365-day paid, lifetime free, expiry auto-downgrade). Per the decision:
  **modules are gated by existing plans**, no new billing engine.

---

## Module → plan gating matrix (proposed, adjustable)

| Module                | Free | Business | Growth |
| --------------------- | ---- | -------- | ------ |
| Customer Login        | ✅   | ✅       | ✅     |
| Customer Wallet       | ❌   | ✅       | ✅     |
| Loyalty & Membership  | ❌   | ✅       | ✅     |
| Invoices              | ❌   | ✅       | ✅     |
| Resources             | ❌   | ✅       | ✅     |
| Teams & Staff         | ❌   | ✅       | ✅     |
| Staff Management      | ❌   | ✅       | ✅     |
| Inventory             | ❌   | ❌       | ✅     |
| Multi-Outlet          | ❌   | ❌       | ✅ (1 outlet on Business) |

Enforced in one place: `lib/modules.js` (catalog + `tenantHasModule()`),
`requireModule()` wrapper for private APIs, and nav-gating in
`app/business/layout.js`.

---

## Phase 0 — Foundation: module catalog + customer entity

**DB (`ensureSchema`)**

1. `tenants.enabledModules jsonb` — resolved set of module keys (defaults
   derived from plan; stored so tenants can see them, re-resolved on plan
   change).
2. `customers` table:
   `id, tenantId→tenants, phone, name, email, passwordHash (nullable),
   googleId (nullable), walletBalance double precision DEFAULT 0,
   points integer DEFAULT 0, lifetimeSpend double precision DEFAULT 0,
   membershipTierId text, isActive, createdAt`
   + unique index `(tenantId, phone)`.

**Code**

3. `lib/modules.js` — `MODULE_CATALOG` (key, label, description, minPlan,
   icon), `getEnabledModules(planSlug)`, `tenantHasModule(tenant, key)`,
   `requireModule(key)` API wrapper (403 + upgrade hint when missing).
4. `app/api/_lib/customer-auth.js` — `requireCustomer(request, tenantId)`
   verifying our own JWT (`role: 'customer'`, carries `customerId` +
   `tenantId`).

## Phase 1 — Customer login & profile (storefront) ⭐ first build

**API**

1. `POST /api/(public)/customer/auth/otp/request` — Supabase OTP,
   auto-creates customer row if missing (tenant resolved from body slug).
2. `POST /api/(public)/customer/auth/otp/verify` — verifies OTP, upserts
   customer, returns Indocia JWT + customer profile.
3. `GET /api/(private)/customer/me` — profile + wallet + points + tier.
4. `PATCH /api/(private)/customer/me` — name / email / saved addresses
   (`customer.addresses jsonb`).

**UI**

5. `app/t/[slug]/account/page.js` — login (phone + OTP), tabs: Profile,
   Wallet, Points & Membership, Orders. Token key: `indocia-customer-token`
   (+ `indocia-customer-<slug>` so one browser can hold multiple tenants).
6. Storefront header: login state + account link (template components in
   `components/slug/templates/*`).
7. Checkout (`app/t/[slug]/cart/page.js` → `POST /api/checkout`): prefill
   customer details when logged in; `orders.customerId` column added so
   history/membership/wallet link to the account.

## Phase 2 — Wallet, loyalty points, membership

**DB**: `wallet_transactions` (id, tenantId, customerId, type
credit|debit, amount, reason, orderId, balanceAfter, createdAt);
`membership_tiers` (id, tenantId, name, minSpend, perks jsonb, orderIndex).

**API**

1. `POST /api/(private)/customer/wallet/topup-request` — customer asks for a
   top-up; business confirms (cash/UPI) → credit. Mirrors the existing
   subscription payment-request pattern.
2. `GET /api/(private)/customer/wallet` — balance + ledger.
3. Business side: `app/api/(private)/business/wallet/...` — list top-up
   requests, confirm/reject, manual credit/debit.
4. Checkout: `payWithWallet` (full or partial) and `redeemPoints` — debit
   atomically in the checkout route; refund wallet/points when order is
   cancelled in `app/api/(private)/business/orders/[id]`.
5. Points accrual on order completion: `pointsRate` column on tenants
   (e.g. 1 pt / ₹100, set in Settings).
6. Tier auto-assignment from `lifetimeSpend`.

**UI**: wallet card + ledger in account page; points + tier badges; business
settings section for points rate & tiers.

## Phase 3 — Invoices

**DB**: `invoices` (id, tenantId, outletId?, customerId, orderId, number
e.g. `INV-2026-0001`, subtotal, discount, total, status, issuedAt,
createdAt). Sequence per tenant.

**API**

1. Auto-create invoice when an order transitions to
   `completed`/`delivered` in the business orders route.
2. `GET /api/(private)/business/invoices` (+ `[id]`) — list / detail.
3. `GET /t/[slug]/invoice/[id]/page.js` — print-optimized invoice (browser
   print → PDF; no new PDF dependency needed; can add server-side PDF later).

**Delivery**: WhatsApp share (wa.me deep link, same pattern as orders),
`mailto:` email link. Optional follow-up: SMTP/Resend for real email —
needs an integration decision.

## Phase 4 — Teams & Staff + Staff Management

**DB**: `users.role` gains `'staff'`; add `permissions jsonb` (per-module
capabilities) and `outletId` to `users`.

**API / UI**

1. Business **Team** page: invite/create staff (name, phone, email,
   password), set role + permission toggles (orders, products, bookings,
   invoices, settings…).
2. `requireAuth` calls tightened per route (manager vs staff permission
   checks, not just role lists).
3. `app/business/layout.js` nav filtered by role/permissions; staff sees
   only allowed sections.
4. **Staff management**: `staff_shifts` (staffId, outletId, day, start, end),
   `staff_attendance` (staffId, date, checkIn, checkOut, status);
   Shifts & Attendance UI page; `orders.assignedStaffId` → assignment
   dropdown on orders; performance = aggregate from completed orders
   (count, revenue) on a Staff detail drawer.

## Phase 5 — Multi-Outlet

**DB**: `outlets` (id, tenantId, slug, name, address, phone,
businessHours jsonb, isActive, orderIndex). `outletId` columns on products,
categories, orders, customers, users, resources, inventory.

**Build order** (biggest refactor — strictly phased)

1. Outlet CRUD (`app/business/outlets` + private API).
2. Scope queries: business dashboard/orders/products APIs accept
   `outletId` filter; "All outlets" view preserved for owners.
3. Storefront: outlet selector on `/t/[slug]`; per-outlet catalog & hours;
   orders tagged with outlet.
4. Business plan note: 1 outlet allowed, Growth = unlimited (enforced by
   `requireModule` / outlet-count check).

## Phase 6 — Resources

**DB**: `resources` (id, tenantId, outletId, name, type
table|chair|room|seat|parking|bed|workstation, zone, capacity, isActive).

1. CRUD page `app/business/resources` (grid by type/zone).
2. Booking link: `orders.resourceId`; availability API
   (`/api/(public)/booking/availability`) extended to consider resources
   booked in overlapping slots.
3. Storefront booking flow: customer picks an available resource.

## Phase 7 — Inventory

**DB**: `inventory_items` (id, tenantId, outletId, productId, sku,
stockQty, lowStockThreshold, expiryDate), `stock_movements` (id, itemId,
type purchase|sale|waste|damage|expiry|adjustment|transfer, qty, note,
refOrderId, createdAt).

1. CRUD + stock adjust UI (`app/business/inventory`), per-outlet.
2. Auto-deduct stock on order completion (one movement per order item).
3. Dashboard alerts: low stock, expiring soon (within N days), damaged/
   expired write-off action.

## Phase 8 — Modular Billing (gating & visibility)

1. `subscription_plans.features` updated in `seedSubscriptionPlans` to list
   modules per matrix above.
2. `changeTenantSubscription` re-syncs `tenants.enabledModules`.
3. Subscription page (`app/business/subscription`) shows a module matrix;
   gated nav items render an "Upgrade" CTA instead of hiding silently.
4. `requireModule` returns `{ error, upgradeRequired: moduleKey }` so the
   dashboard can deep-link to the right plan.

---

## Conventions every phase follows

- All schema changes inside `ensureSchema()` (idempotent, add-column +
  rename helpers, camelCase quoted identifiers, tenant-scoped indexes).
- Private routes under `app/api/(private)/business|customer`, public under
  `app/api/(public)`; responses via `json()` / `err()` helpers.
- Every query is tenant-scoped (`"tenantId" = $1`); customer routes verify
  the JWT tenant matches the requested resource.
- UI: shadcn cards/dialogs, sonner toasts, lucide icons, existing
  orange/rose gradient accents.
- Verification per phase: `tsc`/build + manual API smoke via curl against
  seeded tenant; no destructive DB operations.

## Suggested build sequence

Phase 0 → 1 → 2 (chosen first: Customer Wallet + Login end-to-end), then
3 (Invoices) → 4 (Teams/Staff) → 6 (Resources) → 7 (Inventory) → 5
(Multi-Outlet last in that group since it touches everything) → 8
(gating woven in from Phase 0, finalized last).
