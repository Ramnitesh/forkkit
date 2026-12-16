# Platform Admin Login Contract

## User Flow

The administrator signs in with a 4-digit PIN or with OTP.

PIN: `/platform/login` sends the phone and PIN to the login endpoint, which
checks the PIN hash of the live administrator. Five wrong PINs lock PIN sign-in
for 15 minutes; OTP still works.

OTP:

1. `/platform/login` validates the phone and requests a platform OTP.
2. The OTP endpoint sends a code only when `users` contains an active
   tenantless `admin`.
3. The UI verifies the OTP and submits the Supabase access token to the
   platform login endpoint.
4. The login endpoint verifies the phone access token and live database user,
   signs an eight-hour `platform` JWT, and sets
   `indocia-platform-session` as an HttpOnly `SameSite=Lax` cookie.
5. `/platform/logout` expires only the platform cookie.

A PIN is saved during OTP sign-in (the optional "New 4-digit PIN" field), or with
`npm run platform:pin`, which writes to the database named by `DATABASE_URL`.

## UI

- Entry: `app/platform/login/page.js`
- Shared OTP helpers: `lib/platform/platform-phone-auth.js`
- Legacy platform localStorage keys are removed on login and logout.
- Business session storage is not cleared.

## API Contracts

| Route | Method | Request | Success | Failure |
| --- | --- | --- | --- | --- |
| `/api/platform/login/otp` | POST | `{ phone }` | `200 { success: true }` | `400 { error }`, `429 { error }` |
| `/api/platform/login` | POST | `{ phone, pin }` or `{ phone, accessToken, newPin?, setupPin? }` | `200 { user, redirect: "/platform" }` plus HttpOnly cookie, or `200 { requiresPinSetup: true }` without a cookie (OTP, no PIN or `setupPin`, no `newPin`) | `400/401/403/429 { error }` |
| `/api/platform/logout` | POST | No body | `200 { success: true }` plus cleared cookie | No authentication dependency |

The login response does not expose the platform JWT. The cookie is the session
transport. Unknown/inactive/non-platform phone numbers must not receive a
platform OTP or login session.

## Access and Authorization

- OTP recipient: live `users.role = "admin"`, `tenantId IS NULL`, and
  `isActive IS NOT FALSE`.
- Login verification: Supabase phone token must match the submitted phone.
- Live database user must remain an active tenantless admin.
- Live lookups are centralized in `lib/platform/platform-login.mjs`; route handlers retain
  HTTP, OTP, rate-limit, and cookie concerns.
- Platform API calls read the dedicated cookie and verify the live admin record
  plus server-side section permissions.
- Business API authentication must not accept the platform audience.

## Database

- Primary table: `users`
- Relevant fields: `id`, `tenantId`, `email`, `name`, `phone`, `role`,
  `platformPermissions`, `isActive`, `loginPinHash`, `loginPinFailedAttempts`,
  `loginPinLockedUntil`
- No platform login transaction or session table is currently used.
- Live admin state is queried rather than trusted from browser storage.

## Integrations

- Supabase Phone OTP request and verification
- PostgreSQL live-admin lookup
- Custom HS256 JWT signing and verification

## Rate Limits

- OTP: 5 requests per normalized phone and 20 per IP in 10 minutes.
- Login: 10 attempts per IP/phone combination in 10 minutes.
- Both return `429` and `Retry-After`.
- The primary store is the PostgreSQL `auth_rate_limits` table, shared across
  application instances. It falls back to process-local storage only when the
  table or database is unavailable.

## Compatibility

- Existing platform localStorage JWTs do not authenticate and must sign in again.
- Platform and business audiences remain separate.
- Business session storage is unchanged.
- Logout revokes the session `jti` and clears the browser cookie.
- Revocation requires the `0002_create_platform_sessions` migration to be
  applied before traffic.

## Verification

- Unit: active/inactive/tenant-bound platform eligibility
- Unit: platform audience rejection in business APIs
- Unit: cookie extraction and protected cookie attributes
- Unit: action permissions and unknown-action fail closed
- Unit: malformed platform request schemas
- Unit: fixed-window rate limits
- Production build and route inventory
- Remaining: live Supabase OTP, PostgreSQL login, browser cookie, logout, and
  session-revocation integration tests
