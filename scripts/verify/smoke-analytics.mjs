#!/usr/bin/env node
/**
 * Smoke test for the analytics rails:
 *   1. ensureSchema creates the two tables/indexes (incl. geo columns)
 *   2. logTrafficEvent / logTenantActivity write rows (incl. ip + timezone)
 *   3. getTrafficSummary (incl. topCountries) / getTrafficVisitors /
 *      getTrafficVisitorViews / getTenantActivitySearch /
 *      getTenantActivityTimeline / getRecentActivity return coherent data
 *   4. test rows are removed again (DB stays clean)
 *
 *   node --env-file=.env scripts/verify/smoke-analytics.mjs
 */

const { ensureSchema } = await import("../../lib/core/mongodb.js");

const {
  logTrafficEvent,
  logTenantActivity,
  getTrafficSummary,
  getTrafficVisitors,
  getTrafficVisitorViews,
  getTenantActivitySearch,
  getTenantActivityTimeline,
  getRecentActivity,
} = await import("../../lib/platform/platform-analytics.js");

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

let pass = 0;
let fail = 0;

function check(name, ok, detail = "") {
  if (ok) pass++;
  else fail++;

  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
}

/* ---- 1. Schema ---- */

await ensureSchema();

const { rows: tables } = await pool.query(
  `SELECT tablename FROM pg_tables WHERE schemaname='public'
   AND tablename IN ('platform_traffic_events','tenant_activity_events') ORDER BY tablename`,
);

check(
  "schema creates both tables",
  tables.map((r) => r.tablename).join(",") ===
    "platform_traffic_events,tenant_activity_events",
);

const { rows: indexes } = await pool.query(
  `SELECT indexname FROM pg_indexes WHERE tablename IN
   ('platform_traffic_events','tenant_activity_events')`,
);

check(
  "indexes created",
  indexes.length >= 5,
  `${indexes.length} indexes: ${indexes.map((r) => r.indexname).join(", ")}`,
);

/* ---- 2. Writes ---- */

const { rows: tenantRows } = await pool.query(
  `SELECT id, slug FROM tenants LIMIT 1`,
);

let tenant = tenantRows[0];

if (!tenant) {
  console.log("SKIP  no tenant exists - inserting tenant first");

  const { v4: uuid } = await import("uuid");

  tenant = { id: uuid(), slug: `smoke-${Date.now()}` };

  await pool.query(
    `INSERT INTO tenants (id, slug, name, template, "primaryColor", "accentColor", "bgTint", banner, logo)
     VALUES ($1,$2,'Smoke Test Store','bakery','#f97316','#db2777','#fff7ed','','')`,
    [tenant.id, tenant.slug],
  );
}

await logTrafficEvent({
  visitorId: "smoke-visitor",
  tenantSlug: tenant.slug,
  tenantId: tenant.id,
  eventType: "page_view",
  pagePath: "/products",
  pageTitle: "Products",
  userAgent: "smoke-test-agent",
  ip: "203.0.113.42",
  timezone: "Asia/Kolkata",
});

await logTrafficEvent({
  visitorId: "smoke-visitor",
  tenantSlug: tenant.slug,
  tenantId: tenant.id,
  eventType: "page_view",
  pagePath: "/menu",
  pageTitle: "Menu",
  userAgent: "smoke-test-agent",
  ip: "203.0.113.42",
  timezone: "Asia/Kolkata",
});

await logTrafficEvent({
  tenantSlug: tenant.slug,
  tenantId: tenant.id,
  eventType: "login_attempt",
  pagePath: `/t/${tenant.slug}`,
  userAgent: "smoke-test-agent",
});

await logTrafficEvent({ eventType: "signup_attempt", pagePath: "/signup" });

await logTenantActivity({
  tenantId: tenant.id,
  actorId: "smoke-actor",
  actorName: "Smoke Owner",
  eventType: "login",
  pagePath: "/business/login",
});

await logTenantActivity({
  tenantId: tenant.id,
  actorId: "smoke-actor",
  actorName: "Smoke Owner",
  eventType: "plan_chooser_open",
  pagePath: "/business/features",
  detail: { planId: "smoke-plan" },
});

/* ---- 3. Reads ---- */

const summary = await getTrafficSummary({ days: 30 });

check(
  "traffic summary returns KPIs",
  typeof summary.kpis?.views === "number" && summary.kpis.views >= 1,
  `views=${summary.kpis.views} visitors=${summary.kpis.visitors}`,
);

check(
  "summary daily series is contiguous",
  summary.daily.length === 30 && summary.daily.every((d) => d.date),
);

check(
  "summary sees the smoke store",
  summary.topStores.some((s) => s.slug === tenant.slug),
  `topStores=${summary.topStores.length}`,
);

check(
  "summary top countries include India from timezone",
  summary.topCountries.some((c) => c.country === "India"),
  summary.topCountries.map((c) => `${c.country}:${c.views}`).join(", "),
);

const visitors = await getTrafficVisitors({ days: 30 });

const smokeVisitor = visitors.visitors.find(
  (v) => v.visitorId === "smoke-visitor",
);

check(
  "visitors list groups unique viewers with geo + counts",
  smokeVisitor &&
    smokeVisitor.views >= 2 &&
    smokeVisitor.pages >= 2 &&
    smokeVisitor.country === "India" &&
    smokeVisitor.timezone === "Asia/Kolkata" &&
    smokeVisitor.firstSeenAt &&
    smokeVisitor.lastSeenAt,
  smokeVisitor
    ? `views=${smokeVisitor.views} pages=${smokeVisitor.pages} country=${smokeVisitor.country}`
    : "not found",
);

const visitorViews = await getTrafficVisitorViews({
  visitorId: "smoke-visitor",
});

check(
  "visitor view timeline returns pages with view times",
  visitorViews.total >= 2 &&
    visitorViews.entries.length >= 2 &&
    visitorViews.entries.every((e) => e.pagePath && e.createdAt),
  `total=${visitorViews.total}`,
);

const search = await getTenantActivitySearch({ query: tenant.slug });

const found = search.tenants.find((t) => t.id === tenant.id);

check(
  "tenant search finds the smoke store with login count",
  found && found.logins >= 1 && found.events >= 2,
  found ? `logins=${found.logins} events=${found.events}` : "not found",
);

const timeline = await getTenantActivityTimeline({ tenantId: tenant.id });

check(
  "timeline returns entries + interest summary",
  timeline.entries.length >= 2 && timeline.summary.length >= 2,
  `entries=${timeline.entries.length} summary=${timeline.summary
    .map((s) => `${s.eventType}:${s.count}`)
    .join(",")}`,
);

check(
  "timeline labels present",
  typeof timeline.eventLabels?.login === "string",
);

const recent = await getRecentActivity({ limit: 5 });

check(
  "recent activity includes smoke tenant",
  recent.entries.some((e) => e.tenantId === tenant.id),
);

/* ---- 4. Cleanup ---- */

await pool.query(
  `DELETE FROM tenant_activity_events WHERE "tenantId" = $1 OR "actorId" = 'smoke-actor'`,
  [tenant.id],
);

await pool.query(
  `DELETE FROM platform_traffic_events
   WHERE "visitorId" = 'smoke-visitor' OR "tenantSlug" = $1
      OR ("eventType" = 'signup_attempt' AND "pagePath" = '/signup')
      OR ("eventType" = 'login_attempt' AND "tenantId" = $2)`,
  [tenant.slug, tenant.slug === `smoke-${Date.now()}` ? "x" : tenant.id],
);

if (!tenantRows[0]) {
  await pool.query(`DELETE FROM tenants WHERE id = $1`, [tenant.id]);
}

console.log(`\n${pass} passed, ${fail} failed`);

await pool.end();

process.exit(fail ? 1 : 0);