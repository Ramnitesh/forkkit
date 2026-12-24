DROP TABLE IF EXISTS invoice_sequences;
DROP INDEX IF EXISTS invoices_tenant_type_idx;
DROP INDEX IF EXISTS invoices_order_primary_unique;
DELETE FROM invoices WHERE "docType" = 'credit_note';
CREATE UNIQUE INDEX IF NOT EXISTS invoices_order_unique ON invoices ("orderId");

ALTER TABLE invoices
  DROP COLUMN IF EXISTS "docType", DROP COLUMN IF EXISTS seller, DROP COLUMN IF EXISTS buyer,
  DROP COLUMN IF EXISTS "placeOfSupply", DROP COLUMN IF EXISTS "taxBreakup",
  DROP COLUMN IF EXISTS "taxableValue", DROP COLUMN IF EXISTS cgst, DROP COLUMN IF EXISTS sgst,
  DROP COLUMN IF EXISTS igst, DROP COLUMN IF EXISTS "roundOff", DROP COLUMN IF EXISTS "refInvoiceId",
  DROP COLUMN IF EXISTS reason, DROP COLUMN IF EXISTS "cancelReason", DROP COLUMN IF EXISTS "fiscalYear";
ALTER TABLE orders
  DROP COLUMN IF EXISTS "placeOfSupply", DROP COLUMN IF EXISTS "buyerGstin", DROP COLUMN IF EXISTS "docTypeOverride";
ALTER TABLE customers
  DROP COLUMN IF EXISTS gstin, DROP COLUMN IF EXISTS "legalName", DROP COLUMN IF EXISTS "stateCode";
ALTER TABLE products
  DROP COLUMN IF EXISTS "gstRate", DROP COLUMN IF EXISTS "hsnSac", DROP COLUMN IF EXISTS "taxInclusive";
ALTER TABLE tenants DROP COLUMN IF EXISTS "taxSettings";
