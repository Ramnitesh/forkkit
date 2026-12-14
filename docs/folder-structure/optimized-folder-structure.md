# Optimized Folder Structure

The proposed structure must be based on actual Next.js conventions and preserve
existing aliases and imports.

```text
app/
  api/<area>/<resource>/route.js
  business/<feature>/page...
  t/[slug]/<feature>/page...
components/
  ui/
  business/
  slug/
  platform/
  partner/
  pos/
lib/
  <domain>/service.js
  <domain>/repository.js
  <domain>/validation.js
  <domain>/types.js
docs/
  architecture/
  backend/
  components/
  deployment/
  folder-structure/
  migration/
  performance/
  security/
  testing/
```

This is a proposed target, not an immediate implementation. It can be introduced
incrementally and must preserve existing module exports and API contracts.
