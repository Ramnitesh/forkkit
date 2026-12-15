-- Search settings that do not belong on the tenants row.
CREATE TABLE IF NOT EXISTS tenant_seo_settings (
  "tenantId" text PRIMARY KEY,
  "googleVerification" text,
  "updatedAt" text NOT NULL
);
