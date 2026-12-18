-- Each business's own Cashfree account. Customer payments settle straight to
-- it, so Indocia never holds the money. The secret is stored encrypted
-- (lib/core/secret-box.mjs) and never leaves the server.
CREATE TABLE IF NOT EXISTS tenant_cashfree (
  "tenantId" text PRIMARY KEY,
  "appId" text NOT NULL,
  "secretEnc" text NOT NULL,
  environment text NOT NULL DEFAULT 'sandbox',
  "verifiedAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
