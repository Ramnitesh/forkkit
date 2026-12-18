-- A business's sign-up for a Cashfree account through Indocia's partner
-- programme. Only tracks progress; payments use tenant_cashfree (0010).
CREATE TABLE IF NOT EXISTS tenant_cashfree_onboarding (
  "tenantId" text PRIMARY KEY,
  "merchantId" text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending',
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
