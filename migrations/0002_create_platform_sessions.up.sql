CREATE TABLE IF NOT EXISTS platform_sessions (
  jti text PRIMARY KEY,
  "userId" text NOT NULL,
  "issuedAt" timestamptz NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "revokedAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS platform_sessions_user_idx
  ON platform_sessions ("userId");

CREATE INDEX IF NOT EXISTS platform_sessions_active_idx
  ON platform_sessions ("userId", "expiresAt")
  WHERE "revokedAt" IS NULL;
