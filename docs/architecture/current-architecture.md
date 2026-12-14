# Current Architecture

## Purpose

Describe the architecture and responsibilities found in the repository before
any structural implementation.

## Frontend

- Next.js 15 App Router
- React 18 client/server components
- Marketing routes under `app/(marketing)/`
- Storefront routes under `app/t/[slug]/`
- Business routes under `app/business/`
- Platform routes under `app/platform/`
- Partner routes under `app/partner/`
- Shared UI under `components/ui/`
- Feature UI under `components/business/`, `components/slug/`, `components/platform/`,
  `components/partner/`, `components/pos/`, and related folders

## Backend

- Route handlers under `app/api/`
- Public/private route groups
- Shared auth, tenant, response, and guard helpers under `app/api/_lib/`
- PostgreSQL access and schema bootstrap in `lib/core/mongodb.js`
- Feature/domain logic distributed across `lib/`

## State and integrations

- Zustand stores for tenant, outlet, cart, and wishlist state
- Custom JWT authentication
- Supabase phone OTP
- Cloudinary media
- Cashfree and UPI payments
- Web Push
- WhatsApp/platform integrations
- Microsoft Clarity analytics

## Key Architectural Characteristics

- Strong feature-oriented domain helper separation
- Centralized permission, module, and tenant access helpers
- Several very large route/page/domain files
- Runtime schema evolution mixed with application request handling
- Multiple domain-specific transaction implementations
- Browser-session storage differs by actor: platform JWTs use a dedicated
  HttpOnly cookie; business, customer, and partner tokens remain in
  localStorage
- Dedicated OTP-based platform-admin login with an eight-hour cookie and
  database-backed `jti` revocation migration
