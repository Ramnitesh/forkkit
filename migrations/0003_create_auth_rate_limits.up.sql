CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key text NOT NULL,
  "windowStart" timestamptz NOT NULL,
  count integer NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (key, "windowStart")
);

CREATE INDEX IF NOT EXISTS auth_rate_limits_expires_idx
  ON auth_rate_limits ("expiresAt");
