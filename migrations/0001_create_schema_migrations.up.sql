CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  checksum text NOT NULL,
  started_at timestamptz NOT NULL,
  applied_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  error text
);

CREATE INDEX IF NOT EXISTS schema_migrations_status_idx
  ON schema_migrations(status);
