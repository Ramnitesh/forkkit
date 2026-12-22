-- Fingerprint devices (ZKTeco / eSSL, ADMS push) and the raw punches they send.
-- A punch whose device PIN is not yet mapped to a staff member is kept with a
-- NULL "userId" so it can be replayed once the owner maps the PIN.
CREATE TABLE IF NOT EXISTS attendance_devices (
  id text PRIMARY KEY,
  "tenantId" text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  "outletId" text,
  name text NOT NULL,
  "serialNumber" text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  "lastSeenAt" text,
  "lastPunchAt" text,
  "createdAt" text NOT NULL
);
CREATE INDEX IF NOT EXISTS attendance_devices_tenant_idx
  ON attendance_devices ("tenantId");

CREATE TABLE IF NOT EXISTS attendance_punches (
  id text PRIMARY KEY,
  "tenantId" text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  "deviceId" text NOT NULL REFERENCES attendance_devices(id) ON DELETE CASCADE,
  "devicePin" text NOT NULL,
  "userId" text,
  "punchedAt" text NOT NULL,
  raw text,
  "createdAt" text NOT NULL,
  UNIQUE ("deviceId", "devicePin", "punchedAt")
);
CREATE INDEX IF NOT EXISTS attendance_punches_unmatched_idx
  ON attendance_punches ("tenantId", "devicePin") WHERE "userId" IS NULL;

ALTER TABLE users ADD COLUMN IF NOT EXISTS "biometricPin" text;
CREATE UNIQUE INDEX IF NOT EXISTS users_biometric_pin_idx
  ON users ("tenantId", "biometricPin") WHERE "biometricPin" IS NOT NULL;
