# API errors

Errors are `{ "error": "<message for people>" }`, sometimes with a `code` that
clients switch on. `err(message, status, code)` is in `app/api/_lib/helpers.js`.
Tenant and outlet scoping rules are in `app/api/CLAUDE.md`.

| Status | Meaning |
| --- | --- |
| 400 | The request is invalid |
| 401 | No valid token for this audience |
| 403 | Missing permission or feature, or the store is suspended |
| 404 | Not found, including another store's record |
| 409 | Conflicts with current state, for example OTP needed at checkout |
| 429 | Request limit reached; see `Retry-After` |
| 503 | The request limiter cannot reach the database |

| Code or value | Where |
| --- | --- |
| `tenant_suspended` (in `error`, with `message` and `status`) | Any suspended store |
| `otp_required`, `phone_mismatch` | Checkout and booking identity |
| `item_unavailable`, `invalid_quantity`, `variant_combination_unavailable`, `out_of_stock` | Checkout and booking items |
| `bad_code`, `missing_customer`, `already_redeemed`, `self_coupon`, `same_phone`, `program_off` | Coupons |
| `partner_pending`, `partner_suspended`, `partner_inactive`, `name_required` | Partner portal |

Add a code only when a client must behave differently, and list it here.
