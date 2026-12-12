# API Architecture

## Route Areas

- Public APIs
- Private customer APIs
- Private business APIs
- Platform APIs
- Partner APIs
- Payment callbacks and webhooks
- Tenant public storefront APIs

## Shared Handling

- `app/api/_lib/auth.js`
- `app/api/_lib/customer-auth.js`
- `app/api/_lib/partner-auth.js`
- `app/api/_lib/helpers.js`
- `app/api/_lib/tenant-guard.js`

## Contract Preservation

No route path, query parameter, request field, response field, status code, or
machine-readable error code should change without explicit approval.

## Request Limits

Unauthenticated actions are limited (`lib/public-rate-limit.mjs`). The check runs
before the route looks anything up, writes or sends.

| Route (`POST`) | Per IP | Per phone |
| --- | --- | --- |
| `/api/auth/otp/request`, `/api/customer/auth/otp/request` | 50 per 10 min | 5 per 10 min |
| `/api/auth/otp/verify`, `/api/customer/auth/otp/verify` | 100 per 10 min | 10 per 10 min |
| `/api/signup`, `/api/signup/phone` | 20 per 60 min | none |
| `/api/checkout`, `/api/booking` | 60 per 10 min, per store | none |

Routes in the same row share counters. The IP comes from `x-forwarded-for` or
`cf-connecting-ip`; with neither, only the phone limit applies.

- Over a limit: `429`, `Retry-After` header,
  `{"error":"Too many requests. Try again later."}`
- Limit cannot be checked: `503`,
  `{"error":"Service temporarily unavailable."}`

These two responses were added on 12 Dec 2026 with approval.

## Route Inventory

- Generated inventory: [API Route Inventory](api-route-inventory.md)
- Generate it with `npm run inventory:api`.
- The inventory identifies actor, HTTP methods, detected auth helpers, JSON
  request parsing, and runtime `ensureSchema()` calls.
- It is a baseline aid, not a substitute for route-level request/response
  contract review and integration tests.

## Shared Validation

The platform OTP and login routes use the shared Zod-backed
`parseJsonRequest()` helper. Invalid JSON and malformed request shapes return
the existing `400` response shape:

```text
{"error":"Invalid request body"}
```

Additional routes should adopt schemas incrementally without changing existing
machine-readable error codes or response fields.

For feature-level UI/API/database alignment, see
[Cross-Layer Contracts](../architecture/cross-layer-contracts.md).
