-- One row per distinct error; repeats raise the count. Rows not seen for
-- 30 days are deleted by lib/core/error-tracking.mjs.
CREATE TABLE IF NOT EXISTS error_events (
  fingerprint text PRIMARY KEY,
  kind text NOT NULL,
  label text,
  message text NOT NULL,
  stack text,
  path text,
  count integer NOT NULL DEFAULT 1,
  "firstSeenAt" timestamptz NOT NULL DEFAULT NOW(),
  "lastSeenAt" timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS error_events_last_seen_idx ON error_events ("lastSeenAt");
