-- What each staff member has earned on the services they were tagged on, and
-- what has been paid out. Earned and reversed rows are written by syncing an
-- order (so repeating a save never double counts); payout rows are written when
-- the owner pays staff. The balance due is the sum of "amount".
CREATE TABLE IF NOT EXISTS staff_commission_entries (
  id text PRIMARY KEY,
  "tenantId" text NOT NULL,
  "staffId" text NOT NULL,
  "orderId" text,
  kind text NOT NULL,
  amount double precision NOT NULL,
  note text,
  "createdBy" text,
  "createdAt" text NOT NULL
);
CREATE INDEX IF NOT EXISTS staff_commission_entries_staff_idx
  ON staff_commission_entries ("tenantId", "staffId", "createdAt");
CREATE INDEX IF NOT EXISTS staff_commission_entries_order_idx
  ON staff_commission_entries ("tenantId", "orderId");
