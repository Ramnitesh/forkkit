# Current Folder Structure

```text
app/                 Next.js routes and API handlers
components/          Shared and feature UI
docs/                Existing and audit documentation
hooks/               Small custom React hooks
lib/                 Domain/business/database utilities
public/              Static assets
scripts/             Operational verification and smoke scripts
tests/               Existing test support
types/               Shared type/data declarations
```

The current structure is practical but mixes domain services, database helpers,
seed/migration logic, reusable utilities, and route-specific helpers inside
`lib/`; routes also contain substantial business logic in several areas.
