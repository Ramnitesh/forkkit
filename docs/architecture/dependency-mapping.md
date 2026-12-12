# Dependency Mapping

## Runtime Areas

- Next.js and React: application framework and UI
- `pg`: PostgreSQL
- Zustand: selected client state
- Supabase: OTP integration
- Cloudinary: media storage
- Cashfree: online payments
- `web-push`: browser notifications
- Radix/shadcn primitives: UI
- Recharts: analytics charts
- XLSX: bulk/import/export
- `@hexatech-dev/shared`: partner/platform integrations

## Internal Coupling

Strong coupling is intentional where domain helpers are reused, for example
order status, payment, wallet, inventory, membership, and notification modules.

## Pending Verification

Before dependency decisions:

- Run import/dependency graph tooling.
- Identify unused exports and packages.
- Detect circular imports.
- Check build traces and route bundles.
- Do not remove or upgrade major dependencies without approval.

## Dependency Audit Status

- `npm run audit:dependencies` reports manifest usage references and relative
  import cycles.
- Current report: 590 source files scanned, 61 dependencies with direct source
  references, 10 dependencies/devDependencies with no direct reference,
  both `package-lock.json` and `yarn.lock` present, and zero detected relative
  import cycles.
- Direct-reference absence does not prove a package is unused: Next/config,
  CSS processing, indirect transitive use, or runtime tooling may explain it.
- Do not remove packages from this list without build, config, and bundle
  verification.
- Choose one lockfile owner per repository. Duplicate lockfiles create
  dependency-resolution drift and should be resolved separately.
