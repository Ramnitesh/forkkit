# Reusability Audit

## Purpose

Identify genuine duplication and repeated responsibilities that can be
consolidated without changing behavior.

## Verified Strengths

- Shared API helpers for JSON/error responses
- Shared business auth/module/permission helpers
- Shared order item, pricing, payment, wallet, status, and inventory modules
- Shared UI primitives under `components/ui/`
- Reusable tenant, outlet, and storefront state modules
- Shared POS, invoice, and template components

## Priority Consolidation Opportunities

| Duplicate or repeated area | Existing evidence | Recommended reusable module | Risk |
| --- | --- | --- | --- |
| Route auth + module checks | Several private routes contain repeated setup | Route wrapper around auth, permission, module, tenant checks | Auth behavior must stay identical |
| Database schema bootstrap calls | Many routes call `ensureSchema()` | Deployment migration plus no runtime call | Migration compatibility |
| API fetch/error handling | 239+ fetch/useEffect occurrences | Central client API layer | 401/403 and abort behavior |
| Order status and payment state | Multiple status/payment helper modules | Keep as domain modules; remove duplicate transformations | Settlement rules |
| Settings sections | 3,889-line settings page | Feature-based settings modules/hooks | UI regression |
| Storefront templates | Large template implementations | Shared section primitives plus industry templates | Styling/content regression |
| Platform table workflows | Multiple platform UI tables/modals | Shared table/filter/modal primitives already under `components/platform/ui/` | Permission and pagination differences |
| Transaction setup | Multiple routes/services use manual begin/rollback | Shared PostgreSQL transaction helper | Must preserve dedicated-client semantics |

## Migration Testing

Each extraction requires its own:

- API contract test
- Authorization test
- Domain behavior test
- UI regression test
- Build verification
