ALTER TABLE membership_usages
  DROP COLUMN IF EXISTS "balanceBefore",
  DROP COLUMN IF EXISTS "balanceAfter";
