-- Invoice due date (YYYY-MM-DD, like the day bounds the invoice list filters on).
-- Null means no due date: the invoice is never shown as overdue.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "dueDate" text;

CREATE INDEX IF NOT EXISTS invoices_tenant_due_idx
  ON invoices ("tenantId", "dueDate") WHERE "dueDate" IS NOT NULL;
