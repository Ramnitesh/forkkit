-- GST invoicing: tenant tax profile, per-item GST fields, buyer GSTIN,
-- document types on invoices and a race-safe numbering sequence per type.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS "taxSettings" jsonb;

ALTER TABLE products ADD COLUMN IF NOT EXISTS "gstRate" double precision;
ALTER TABLE products ADD COLUMN IF NOT EXISTS "hsnSac" text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS "taxInclusive" boolean;

ALTER TABLE customers ADD COLUMN IF NOT EXISTS gstin text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS "legalName" text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS "stateCode" text;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS "placeOfSupply" text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "buyerGstin" text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "docTypeOverride" text;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "docType" text NOT NULL DEFAULT 'receipt';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS seller jsonb;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS buyer jsonb;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "placeOfSupply" text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "taxBreakup" jsonb;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "taxableValue" double precision NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cgst double precision NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sgst double precision NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS igst double precision NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "roundOff" double precision NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "refInvoiceId" text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "cancelReason" text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "fiscalYear" text;

-- A credit note shares an order with its invoice, so "orderId" can no longer
-- be unique across all document types: only the original document is.
DROP INDEX IF EXISTS invoices_order_unique;
CREATE UNIQUE INDEX IF NOT EXISTS invoices_order_primary_unique
  ON invoices ("orderId") WHERE "docType" <> 'credit_note' AND status <> 'cancelled';

CREATE INDEX IF NOT EXISTS invoices_tenant_type_idx
  ON invoices ("tenantId", "docType", "issuedAt" DESC);

CREATE TABLE IF NOT EXISTS invoice_sequences (
  "tenantId" text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  "docType" text NOT NULL,
  "fiscalYear" text NOT NULL,
  "nextNumber" integer NOT NULL DEFAULT 1,
  PRIMARY KEY ("tenantId", "docType", "fiscalYear")
);
