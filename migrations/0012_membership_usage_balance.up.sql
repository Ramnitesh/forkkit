-- The credit a membership (or its shared pool) held before and after each use,
-- written when the use happens. Older rows stay NULL and are worked out on read.
ALTER TABLE membership_usages
  ADD COLUMN IF NOT EXISTS "balanceBefore" numeric,
  ADD COLUMN IF NOT EXISTS "balanceAfter" numeric;
