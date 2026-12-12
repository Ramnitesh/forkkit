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
