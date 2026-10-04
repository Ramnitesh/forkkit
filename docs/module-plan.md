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
- Phase 9 (customer referral & rewards): **DONE** — `referrals` feature
  key (requires `customerWallet`) + `referral_programs` /
  `customer_referrals` tables + `customers.referralCode`; one trigger in
  the orders completion hook covers orders and bookings alike
  (bookings are order rows); the referred customer's bonus credited at bind
  time and clawed back if that order is cancelled, the referrer's reward
  held behind the completed-and-paid gate; per-side idempotent wallet
  credits; `ReferralPanel` on `/business/features`; storefront Referrals tab;
  a hand-typeable code field on the storefront login screen and one on the
  business customer dialog (see design note 11 in Phase 9).

Remaining ideas (not in original scope): per-outlet filters on the
orders/products dashboard pages, real email delivery for invoices,
server-side invoice PDFs, monthly referral payout caps, email-match fraud
checks.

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

## Phase 9 — Customer Referral & Rewards

Customers refer new customers. The **referred customer's bonus is credited
the moment the code binds**, so it is spendable on the very order that earns
the referrer anything; the **referrer's reward is held back** until that
referred customer completes a qualifying order or booking and it is paid.

**Gating**: a Features-catalog add-on (`referrals`, `requires:
"customerWallet"`), *not* a plan module. Paid for through the existing
feature-payment flow and configured on `/business/features` via
`components/business/ReferralPanel.jsx`, alongside `WalletPanel` and
`MembershipPanel`. `getRequiredFeatureKeys` is transitive, so naming the
wallet alone pulls the customer directory in too.

**DB (`ensureSchema`)** — `customers.referralCode` (unique per tenant),
`referral_programs` (one row per tenant: both reward amounts, minimum
order value, attribution window, which order kinds qualify, require-paid),
and `customer_referrals` (one row per referred customer, for the life of
the tenant): `referredCreditedAt`, `referredClawbackedAt`, `referredApplied`,
`boundBy`, `boundByUserId`.

**Design notes worth not undoing later:**

1. **The two sides settle at different moments, on purpose.** The referred
   bonus has to exist *before* the order is placed — that is the order it is
   meant to discount. The referrer reward is the expensive side and stays
   behind the "completed and paid" gate, which is what stops a stream of
   throwaway signups each collecting a payout.

2. **Reward amounts are snapshotted onto the referral at bind time**, not
   read from the program at payout. Editing the program must never rewrite
   what an existing referral earned.

3. **`referredCreditedAt` and `referredClawbackedAt` describe the bonus's
   current state, not its history.** The credit stamp is set while the
   customer holds the money; the clawback clears it and stamps itself, and
   never clears. That split is what lets both directions work off one credit
   function: a clawed-back referral looks claimable again, so a later
   qualification restores the bonus through the same path a fresh bind uses
   (`shouldRestoreClawedBackBonus`). The audit trail is the wallet ledger —
   credit, reversal and restoration are three separate rows with distinct
   reasons.

4. **The clawback keys on the referral still being un-qualified**, not on the
   cancelled order being the qualifying one. The narrow rule leaves a free
   cycle open: place an order, cancel it before completing, and
   `qualifyingOrderId` is never set, so there is nothing to compare against —
   repeat per account, bonus kept. Once a referral has qualified the bonus is
   earned and stays, even if an unrelated later order is cancelled.

5. **The clawback is allowed to overdraw, and only it passes `allowNegative`
   to `applyWalletTransaction`.** The bonus is spendable, so by cancellation
   the customer may have used it elsewhere and the tenant is still owed the
   reversal; refusing the debit would leave the bonus in the wallet forever,
   which is exactly the loss the clawback exists to prevent. A negative
   balance needs no special handling downstream — ordinary debits keep their
   `walletBalance >= amount` guard, so wallet payment simply fails until the
   customer earns it back.

6. **A single `status` cannot describe two independently-timed payouts.** It
   tracks the referral's lifecycle for the referrer's benefit. The referred
   customer's state is read from `referredCreditedAt`; anything inferring it
   from `status` is wrong, since at bind time the money has already moved
   while `status` is still `pending`.

7. **Payout idempotency uses conditional `UPDATE ... IS NULL RETURNING`
   claims**, one per side. A half-finished payout retries only the missing
   side; a single `status='credited'` would force both wallet writes and the
   status flip into one transaction and lose that. The completion hook runs
   again on every re-completion, so this guard is load-bearing.

8. **The trigger does not check feature entitlement.**
   `processReferralRewardForOrder` runs off the order row alone, so a
   referral earned legitimately still settles if the tenant lets the
   feature lapse and renew later. Gating stays on the config and UI paths.

9. **Fraud: same-phone, plus one referral per account.** Referred and
   referrer phones are compared on their last 10 digits so `+91`/`0` prefixes
   cannot dodge it. The account-level guard is the unique index on
   `("tenantId","referredCustomerId")`, enforced in the database rather than
   only in a pre-check, because a binding code is now accepted against an
   *existing* customer row — guest checkout creates that row first via
   `ensureCustomerRecord`, and a referred friend usually checks out as a guest
   rather than signing up.

10. **There is one code path, not two.** The tenant's
    `POST /api/business/referrals/apply` calls the same `bindReferral` the
    customer's own OTP verify does, so every guard applies identically. A
    second implementation of the fraud rules would be a second ruleset to keep
    in sync — and the guards are the whole protection. Provenance is recorded
    on the row (`boundBy`, `boundByUserId`) rather than by having a separate
    flow.

11. **A code has to be typeable, not just followable.** The feature shipped
    with exactly one way in — a `?ref=` link — which made the most common
    case, a friend forwarding "use my code ABC123" as plain text over
    WhatsApp, a dead end. Supporting decisions:
    - The login screen has a **Referral code** field (collapsed behind
      "Have a referral code?", auto-opened and pre-filled when the visitor
      arrived on a link). It validates live against
      `POST /api/customer/referrals/validate` so a typo surfaces immediately
      rather than after the customer has typed a phone number and waited for
      an SMS. A failed check never blocks signup — the code is re-resolved
      server-side at verify anyway.
    - The customer dialog on `/business/customers` has an **Apply referral
      code** field, gated on `referrals:create`. This is the catch-all for
      everyone the typing path misses: someone who orders by phone, someone
      whose friend said the code out loud, someone who signed up before the
      feature was on.
    - **Share links must be a full canonical origin**
      (`getTenantOrigin` in `lib/navigation.js` → `https://<slug>.indocia.in`),
      never `getTenantUrl`. The canonical storefront is a subdomain, where a
      hostless `/t/<slug>` path does not resolve, and `getTenantUrl` returns a
      *relative* path by design once it detects a tenant subdomain.
      `ReferralCapture` takes the slug as a prop for the same reason: it used
      to parse `window.location.pathname` for `/t/<slug>`, which is simply
      `"/"` on a tenant subdomain, so every shared link was silently dropped
      on the primary storefront form.
    - The share message lives in exactly one place, behind
      `POST /api/customer/referrals/share`. The client used to assemble its
      own copy of the sentence; the two drifted. It now states the two timings
      separately, because "we both get wallet credit on your first order" is
      wrong for the referred side.

12. **A referred customer has to be able to see their own bonus.** The
    storefront summary used to be outbound-only, so money appeared in a
    wallet with nothing in the UI explaining it.
    `getCustomerReferralSummary` now also returns `referredBy` (first name
    only — the customer already knows who sent the code, and it keeps the
    response from becoming a directory lookup by phone number), and the
    Referrals tab renders a "You were referred by X" card that says plainly
    whether the bonus is currently in the wallet.

13. **A credited bonus has to be *spent* on the order, not just shown.**
    Crediting the wallet is only half of it. The storefront's wallet control
    defaulted off on both surfaces (`cart/page.js`, `booking-page.jsx`), so
    money landed in a wallet with nothing telling the customer it was theirs —
    the bonus simply stranded. Checkout and booking now apply the held bonus
    themselves, server-side, so it cannot be bypassed by a client that does not
    know about it:
    - **Only the bonus, never the balance.** A wallet mixes earned reward with
      the customer's own topped-up cash, and this is spent without them
      touching a toggle. The server can compute `min(bonus, due)` exactly, so
      there is no reason to reach past the reward to the money they paid in.
    - **Clamped to the balance the customer actually has.** A held bonus and the
      balance can legitimately disagree — an admin adjustment can take a wallet
      negative while `referredCreditedAt` is still set — and unlike a customer
      ticking a toggle against a stale figure, a failed debit on this path must
      not 400 the order. Clamping up front means it cannot be the thing that
      fails.
    - **`referralBonusOptOut` is the untick.** It has to be sent whenever a bonus
      is held, not only when a toggle is on; otherwise unticking changes nothing
      and the customer is charged a bonus they just declined.
    - **The toggle still exists, pre-ticked and named** ("Apply your referral
      bonus"). That is transparency, not consent-gating: the reduction appears
      in the total they confirm, with a reason, instead of arriving later as an
      unexplained debit. The WhatsApp order summary names it too, so the tenant
      is not the last to find out.

14. **`referredApplied` exists because spending a bonus is invisible to the
    referral row.** `referredCreditedAt` answers "was this credited and not
    clawed back", not "is the money still in the wallet" — drawing the bonus is
    an ordinary wallet debit that never touches the referral. Without the
    running total, a fully spent bonus kept being offered on the next order,
    where the balance clamp would quietly take the customer's own topped-up cash
    while reporting it as the reward. `availableReferredBonus` does the
    subtraction and is the single place that answers "what is left"; it is zero
    whenever `referredCreditedAt` is not set.
    - The counter is capped with `LEAST("referredRewardAmount", …)`, so a double
      call cannot push it past what was granted.
    - **Both the credit path and the clawback reset it to 0.** Whichever makes
      the money available again also makes all of it available — otherwise a
      restored bonus would come back already half spent. The clawback's
      failure-rollback restores the previous total rather than zeroing it,
      because that path un-does the clawback.
    - It is bookkeeping only, and deliberately cannot throw. A failure leaves
      the bonus looking marginally more available than it is, which the balance
      clamp still catches; failing the customer's order over a counter would
      not be acceptable.

15. **The bonus can only reach the first order if the customer is logged in when
    they place it.** A guest checkout is placed anonymously, so the code cannot
    bind until afterwards and the bonus covers the next order instead. This is
    inherent to spending a wallet against an anonymous order, not something to
    code around, and it is the same open question as whether a guest-checkout
    customer may bind a code at all.

**Verification**: `scripts/check-referrals.mjs` (93 pure-rule checks, no DB,
including the clawback, the restore gates and `availableReferredBonus`),
`scripts/verify-referrals.mjs` (24 live payout checks, asserting a re-completed
order does not double-credit), `scripts/verify-referral-immediate.mjs` (75 live
checks: the immediate credit, the clawback including the overdraw case, the
restore-on-qualify edge, both entry paths reaching the same guards, and
auto-apply on both checkout and booking — including the clamp, the opt-out, a
partly spent bonus, a spent bonus not eating a later top-up, and no referral at
all), and `scripts/verify-referral-entry.mjs` (28 checks on the customer-facing
entry point: code validation, canonical share links, capture, and the login
field).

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
