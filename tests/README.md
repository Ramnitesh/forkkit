# Tests

| Folder | What is in it | Run |
|---|---|---|
| `unit/` | No database. Mirrors the source tree: `lib/pos/scan-match.mjs` is tested by `unit/lib/pos/scan-match.test.mjs`. | `npm test` |
| `integration/` | Needs a disposable database (`TEST_DATABASE_URL`). Grouped by feature, because one test covers several files. | `npm run test:integration` |
| `e2e/` | Browser tests against their own copy of the app. | `npm run test:e2e` |

## Which tests cover a file?

```sh
npm run test:map                  # every tested source file and its tests
npm run test:map -- lib/growth/coupons   # only files whose path contains this
```

## Integration folders

| Folder | Covers |
|---|---|
| `auth/` | Business, customer, partner and platform sign-in sessions |
| `bookings/` | Availability and claiming a slot |
| `orders/` | Storefront orders, order time windows, product prices |
| `payments/` | Cashfree orders, coupon rewards, money and stock |
| `platform/` | Platform team, partner team, bulk data, free features, traffic sources |
| `security/` | Access rules, image ownership, public rate limits |
| `system/` | Database, schema drift, error tracking, notifications |

## Browser tests

| File | Covers |
|---|---|
| `e2e/sign-in.spec.mjs` | Signing in |
| `e2e/screens.spec.mjs` | Screens open without errors |
| `e2e/orders.spec.mjs` | Ordering |
| `e2e/flows.spec.mjs` | Other user flows |

## Adding a test

- One source file: put it at the same path under `unit/`, with the same name.
- Several files: name it after the main one, or put it in the matching `integration/` folder.
- `unit/lib/business-login-boundary` and `unit/lib/platform-auth` cover several `lib/` files each.
- `unit/scripts/rule-checks` runs the `scripts/checks/*.mjs` rule checks.
