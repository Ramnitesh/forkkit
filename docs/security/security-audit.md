# Security Audit

## Scope

Authentication, authorization, API validation, configuration, browser storage,
database access, infrastructure headers, uploads, external integrations,
logging, and tenant isolation.

## Findings

| Finding | Risk | Evidence | Status |
| --- | --- | --- | --- |
| JWT fallback secret | Critical | Production now requires `JWT_SECRET` at startup and token use; development fallback is isolated to non-production | Mitigated |
| Wildcard CORS and permissive framing | High | API CORS uses an exact `CORS_ORIGINS` allowlist in middleware; wildcard entries are ignored; page/API responses set frame denial | Mitigated; tenant/approved embedding origins remain deployment decisions |
| Browser-stored bearer tokens | High | All sessions use HttpOnly cookies and the OTP provider session is non-persistent; old tokens in the Authorization header are still accepted until stage 4 of the [plan](session-cookie-plan.md) | Header removal and server-side revocation are open |
| Runtime signup transaction misuse | Critical | Signup and seed transactions now use dedicated PostgreSQL clients | Code fix; PostgreSQL integration coverage open |
| Public mutation abuse controls | High | Platform OTP and login have PostgreSQL fixed-window limits; business and partner login lock after wrong PINs; OTP requests are limited per phone and IP; signup, checkout, booking and OTP verification have no app-level limit | Partial; live migration adoption and remaining mutation coverage |
| Incomplete/malformed password hash handling | Medium | Password format is validated before scrypt and timing-safe comparison | Mitigated; hash algorithm migration remains open |
| Production secret/config validation | Medium | JWT startup validation exists; database/payment/push environment checks are not complete | Partial |
| JWT parser validation | Medium | Verifier now enforces HS256, exact token structure, numeric `iat`/`exp`, and timing-safe signature comparison | Mitigated |
| Shared platform/business login entry point | High | Dedicated `/platform/login` and `/api/platform/login` issue revocable platform-audience JWTs in an HttpOnly cookie; logout revokes `jti`; `/api/platform/login/otp` sends only to active tenantless platform admins; platform actions enforce live admin and section permissions | Login/session separation and session-row revocation implemented; missing-table fail-close and database-backed tests remain open |

No secret values are reproduced in this document.

## Verification Requirements

- Production startup validation for all required secrets
- Cross-tenant authorization tests
- Staff permission integration tests
- JWT structure, expiration, and revocation tests
- CORS/preflight tests
- CSP/frame-policy tests
- Upload file type/size tests
- Webhook signature tests
