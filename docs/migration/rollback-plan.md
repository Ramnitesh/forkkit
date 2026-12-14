# Rollback Plan

## Required Preconditions

- Clean or understood Git worktree
- Dedicated branch
- Baseline build/test status
- Database backup or reversible migration strategy
- Critical workflow snapshot
- Small commit boundaries

## For Source Regressions

1. Stop the affected migration.
2. Identify the failing workflow or dependency.
3. Restore the last known working commit or revert only affected commits.
4. Preserve database state unless the rollback has a tested data path.
5. Document the cause and safer approach.

## For Database Regressions

1. Stop rollout traffic before further migration steps.
2. Restore the last backward-compatible application version.
3. Execute a reviewed down migration or restoration procedure.
4. Verify row counts and critical financial/accounting invariants.
5. Do not perform destructive cleanup until data verification succeeds.

## For External Integration Regressions

1. Disable the affected integration flag if available.
2. Preserve existing API contracts and external callback behavior.
3. Re-run payment, webhook, WhatsApp, OTP, and push smoke tests.
