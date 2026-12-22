DROP TABLE IF EXISTS customer_outstanding_entries;
ALTER TABLE orders DROP COLUMN IF EXISTS "duesCollected";
ALTER TABLE customers DROP COLUMN IF EXISTS "outstandingAmount";
