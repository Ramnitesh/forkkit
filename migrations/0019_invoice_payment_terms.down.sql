DROP INDEX IF EXISTS invoices_tenant_due_idx;
ALTER TABLE invoices DROP COLUMN IF EXISTS "dueDate";
