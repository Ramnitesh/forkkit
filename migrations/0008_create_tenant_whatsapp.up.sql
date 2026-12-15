-- Per-business WhatsApp (hexatech-platform Embedded Signup). The platform owns
-- the real state; these tables cache it for the UI and hold what only we can:
-- callback de-duplication and customer opt-outs. businessId == "tenantId".
CREATE TABLE IF NOT EXISTS tenant_whatsapp_connections (
  "tenantId" text PRIMARY KEY,
  status text NOT NULL DEFAULT 'disconnected',
  readiness text,
  "requiredAction" text,
  "messagingTier" text,
  "qualityRating" text,
  "updatedAt" text NOT NULL
);

-- webhook-id of every callback already handled (at-least-once delivery).
CREATE TABLE IF NOT EXISTS whatsapp_callback_events (
  "webhookId" text PRIMARY KEY,
  "receivedAt" text NOT NULL
);

-- STOP-style replies. We own suppression; the platform keeps no list.
CREATE TABLE IF NOT EXISTS whatsapp_opt_outs (
  "tenantId" text NOT NULL,
  phone text NOT NULL,
  "createdAt" text NOT NULL,
  PRIMARY KEY ("tenantId", phone)
);
