-- A rename in commit b911a64 turned this table's "referrer" column into
-- "sharer" while the queries kept using "referrer". The table is created here
-- first so the migration also works before the app has ever started.
CREATE TABLE IF NOT EXISTS platform_traffic_events (
  id text PRIMARY KEY,
  "visitorId" text,
  "tenantSlug" text,
  "tenantId" text,
  "eventType" text NOT NULL,
  "pagePath" text,
  "pageTitle" text,
  sharer text,
  referrer text,
  source text,
  "utmSource" text,
  "utmMedium" text,
  "utmCampaign" text,
  "searchQuery" text,
  "userAgent" text,
  "deviceType" text,
  "clientIp" text,
  timezone text,
  country text,
  city text,
  region text,
  "ownerName" text,
  "ownerPhone" text,
  "createdAt" text NOT NULL
);

ALTER TABLE platform_traffic_events ADD COLUMN IF NOT EXISTS referrer text;
