-- Money a customer still owes: a bill put "on account" (Outstanding payment method)
-- adds to it, and the next collection or a manual collection takes it off.
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS "outstandingAmount" double precision NOT NULL DEFAULT 0;

-- Previous outstanding that a charge cleared together with its own bill, so
-- cancelling or editing that order can put it back.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS "duesCollected" double precision NOT NULL DEFAULT 0;

-- Every change to a customer's outstanding, for history and checking.
CREATE TABLE IF NOT EXISTS customer_outstanding_entries (
  id text PRIMARY KEY,
  "tenantId" text NOT NULL,
  "customerId" text NOT NULL,
  "orderId" text,
  kind text NOT NULL,
  amount double precision NOT NULL,
  "balanceAfter" double precision NOT NULL,
  method text,
  note text,
  "createdBy" text,
  "createdAt" text NOT NULL
);
CREATE INDEX IF NOT EXISTS customer_outstanding_entries_customer_idx
  ON customer_outstanding_entries ("tenantId", "customerId", "createdAt");
