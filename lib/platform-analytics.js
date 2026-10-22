import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb.js";
import { countryFromTimezone } from "./geo.js";

/* =========================================================
   EVENT CATALOG
========================================================= */

/**
 * Anonymous public traffic events.
 *
 * Written by the public beacon (`/api/track`) and the public
 * signup / customer-login routes. `page_view` is the raw storefront
 * and marketing page visit; `login_attempt` is a storefront customer
 * asking for an OTP; `signup_attempt` is a visitor going through the
 * tenant registration flow.
 */
export const TRAFFIC_EVENT_TYPES = {
  page_view: "page_view",
  login_attempt: "login_attempt",
  signup_attempt: "signup_attempt",
};

export const TRAFFIC_EVENT_LABELS = {
  page_view: "Page view",
  login_attempt: "Login attempt",
  signup_attempt: "Signup attempt",
};

/**
 * Tenant activity events.
 *
 * Written server-side by the business routes (login, payments,
 * feature requests) and client-side through the authenticated
 * `/api/business/track` endpoint (page views, chooser opens).
 */
export const TENANT_ACTIVITY_EVENT_TYPES = {
  login: "login",
  page_view: "page_view",
  plan_chooser_open: "plan_chooser_open",
  feature_manage_open: "feature_manage_open",
  payment_submitted: "payment_submitted",
  feature_requested: "feature_requested",
  feature_deactivated: "feature_deactivated",
  free_plan_activated: "free_plan_activated",
};

export const TENANT_ACTIVITY_EVENT_LABELS = {
  login: "Signed in",
  page_view: "Viewed a page",
  plan_chooser_open: "Opened the plan chooser",
  feature_manage_open: "Opened feature settings",
  payment_submitted: "Submitted a plan payment",
  feature_requested: "Requested a feature",
  feature_deactivated: "Turned off a feature",
  free_plan_activated: "Activated the free plan",
};

/* =========================================================
   WRITE HELPERS (best-effort - tracking never fails a request)
========================================================= */

function cleanText(value, maxLength = 500) {
  if (value === null || value === undefined) return null;

  const text = String(value).trim();

  return text ? text.slice(0, maxLength) : null;
}

/**
 * Record one anonymous traffic event. Fire-and-forget: any failure
 * is logged and swallowed so tracking can never break a page or a
 * signup/login flow.
 */
export async function logTrafficEvent({
  visitorId,
  tenantSlug = null,
  tenantId = null,
  eventType,
  pagePath = null,
  pageTitle = null,
  referrer = null,
  userAgent = null,
  deviceType = null,
  ip = null,
  timezone = null,
}) {
  if (!eventType) return null;

  try {
    await ensureSchema();

    const db = getDb();

    const cleanTimezone = cleanText(timezone, 80);

    const country = countryFromTimezone(cleanTimezone);

    await db.query(
      `
        INSERT INTO platform_traffic_events (
          id, "visitorId", "tenantSlug", "tenantId", "eventType",
          "pagePath", "pageTitle", referrer, "userAgent", "deviceType",
          "clientIp", timezone, country, "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      `,
      [
        uuid(),
        cleanText(visitorId, 200),
        cleanText(tenantSlug, 100),
        cleanText(tenantId, 100),
        cleanText(eventType, 50),
        cleanText(pagePath, 500),
        cleanText(pageTitle, 300),
        cleanText(referrer, 500),
        cleanText(userAgent, 500),
        cleanText(deviceType, 30),
        cleanText(ip, 64),
        cleanTimezone,
        country,
        new Date().toISOString(),
      ],
    );
  } catch (error) {
    console.error("Traffic tracking failed:", error);
  }

  return null;
}

/**
 * Record one tenant activity event (what a tenant's team does in the
 * business dashboard). Fire-and-forget like logTrafficEvent.
 */
export async function logTenantActivity({
  tenantId,
  actorId = null,
  actorName = null,
  eventType,
  pagePath = null,
  detail = null,
}) {
  if (!tenantId || !eventType) return null;

  try {
    await ensureSchema();

    const db = getDb();

    await db.query(
      `
        INSERT INTO tenant_activity_events (
          id, "tenantId", "actorId", "actorName", "eventType",
          "pagePath", detail, "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        uuid(),
        cleanText(tenantId, 100),
        cleanText(actorId, 100),
        cleanText(actorName, 200),
        cleanText(eventType, 50),
        cleanText(pagePath, 500),
        detail && typeof detail === "object" ? JSON.stringify(detail) : null,
        new Date().toISOString(),
      ],
    );
  } catch (error) {
    console.error("Tenant activity tracking failed:", error);
  }

  return null;
}

/* =========================================================
   TRAFFIC SUMMARY
========================================================= */

function isoDaysAgo(days) {
  const date = new Date();

  date.setDate(date.getDate() - days);

  return date.toISOString();
}

function lastNDays(days, isoFormat = true) {
  const out = [];

  const now = new Date();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(now);

    day.setDate(day.getDate() - offset);

    out.push(isoFormat ? day.toISOString().slice(0, 10) : day);
  }

  return out;
}

/**
 * Platform-level traffic summary over the last `days` days:
 * KPI counts, a per-day views/visitors series and the top
 * stores / pages / templates so the admin can see where the
 * traffic is coming from and who is browsing what.
 */
export async function getTrafficSummary({ days = 14 } = {}) {
  await ensureSchema();

  const db = getDb();

  const windowDays = Math.min(90, Math.max(1, Number(days) || 14));

  const since = isoDaysAgo(windowDays);

  const [kpiRows, dailyRows, storeRows, pageRows, templateRows, countryRows] =
    await Promise.all([
      /*
       * KPIs - totals across the window plus today's snapshot. The
       * core counts (views, visitors, active stores) are page views
       * only; login and signup attempts are reported beside them.
       */
      db.query(
        `
          SELECT
            COUNT(*) FILTER (WHERE "eventType" = 'page_view')::integer
              AS views,
            COUNT(DISTINCT "visitorId")
              FILTER (WHERE "eventType" = 'page_view')::integer
              AS visitors,
            COUNT(DISTINCT "tenantSlug")
              FILTER (WHERE "eventType" = 'page_view')::integer
              AS activeStores,
            COUNT(*) FILTER (WHERE "eventType" = 'login_attempt')::integer
              AS loginAttempts,
            COUNT(*) FILTER (WHERE "eventType" = 'signup_attempt')::integer
              AS signupAttempts
          FROM platform_traffic_events
          WHERE "createdAt" >= $1
        `,
        [since],
      ),

      /*
       * Per-day page views and unique visitors - filled to a
       * contiguous series in JS so the chart has no holes.
       */
      db.query(
        `
          SELECT
            "createdAt"::timestamp::date AS day,
            COUNT(*)::integer AS views,
            COUNT(DISTINCT "visitorId")::integer AS visitors
          FROM platform_traffic_events
          WHERE "eventType" = 'page_view'
            AND "createdAt" >= $1
          GROUP BY "createdAt"::timestamp::date
          ORDER BY day
        `,
        [since],
      ),

      /*
       * Stores ranked by views, with their names and templates
       * for the top-stores table.
       */
      db.query(
        `
          SELECT
            e."tenantSlug" AS slug,
            t.name,
            t.template,
            COUNT(*)::integer AS views,
            COUNT(DISTINCT e."visitorId")::integer AS visitors
          FROM platform_traffic_events e
          LEFT JOIN tenants t ON t.slug = e."tenantSlug"
          WHERE e."eventType" = 'page_view'
            AND e."tenantSlug" IS NOT NULL
            AND e."createdAt" >= $1
          GROUP BY e."tenantSlug", t.name, t.template
          ORDER BY views DESC
          LIMIT 20
        `,
        [since],
      ),

      /*
       * Most-visited pages (storefront + marketing combined).
       */
      db.query(
        `
          SELECT
            "pagePath" AS path,
            COUNT(*)::integer AS views
          FROM platform_traffic_events
          WHERE "eventType" = 'page_view'
            AND "pagePath" IS NOT NULL
            AND "createdAt" >= $1
          GROUP BY "pagePath"
          ORDER BY views DESC
          LIMIT 20
        `,
        [since],
      ),

      /*
       * Which storefront templates attract the most traffic.
       */
      db.query(
        `
          SELECT
            COALESCE(t.template, 'other') AS template,
            COUNT(*)::integer AS views
          FROM platform_traffic_events e
          LEFT JOIN tenants t ON t.slug = e."tenantSlug"
          WHERE e."eventType" = 'page_view'
            AND e."createdAt" >= $1
          GROUP BY COALESCE(t.template, 'other')
          ORDER BY views DESC
        `,
        [since],
      ),

      /*
       * Where visitors come from - the country label recorded at
       * ingest time (derived from the browser timezone).
       */
      db.query(
        `
          SELECT
            COALESCE(country, 'Unknown') AS country,
            COUNT(*)::integer AS views,
            COUNT(DISTINCT "visitorId")::integer AS visitors
          FROM platform_traffic_events
          WHERE "eventType" = 'page_view'
            AND "createdAt" >= $1
          GROUP BY COALESCE(country, 'Unknown')
          ORDER BY views DESC
        `,
        [since],
      ),
    ]);

  const today = new Date().toISOString().slice(0, 10);

  const todayResult = await db.query(
    `
      SELECT
        COUNT(*)::integer AS views,
        COUNT(DISTINCT "visitorId")::integer AS visitors
      FROM platform_traffic_events
      WHERE "eventType" = 'page_view'
        AND "createdAt"::timestamp::date = $1::date
    `,
    [today],
  );

  const byDay = Object.fromEntries(
    dailyRows.rows.map((row) => [
      row.day instanceof Date ? row.day.toISOString().slice(0, 10) : String(row.day).slice(0, 10),
      { views: row.views, visitors: row.visitors },
    ]),
  );

  const daily = lastNDays(windowDays).map((date) => ({
    date,
    views: byDay[date]?.views || 0,
    visitors: byDay[date]?.visitors || 0,
  }));

  return {
    days: windowDays,

    kpis: {
      views: Number(kpiRows.rows[0]?.views || 0),
      visitors: Number(kpiRows.rows[0]?.visitors || 0),
      activeStores: Number(kpiRows.rows[0]?.activeStores || 0),
      loginAttempts: Number(kpiRows.rows[0]?.loginAttempts || 0),
      signupAttempts: Number(kpiRows.rows[0]?.signupAttempts || 0),
      todayViews: Number(todayResult.rows[0]?.views || 0),
      todayVisitors: Number(todayResult.rows[0]?.visitors || 0),
    },

    daily,

    topStores: storeRows.rows.map((row) => ({
      slug: row.slug,
      name: row.name || row.slug,
      template: row.template || "unknown",
      views: Number(row.views || 0),
      visitors: Number(row.visitors || 0),
    })),

    topPages: pageRows.rows.map((row) => ({
      path: row.path,
      views: Number(row.views || 0),
    })),

    templates: templateRows.rows.map((row) => ({
      template: row.template,
      views: Number(row.views || 0),
    })),

    topCountries: countryRows.rows.map((row) => ({
      country: row.country,
      views: Number(row.views || 0),
      visitors: Number(row.visitors || 0),
    })),

    eventTypes: Object.values(TRAFFIC_EVENT_TYPES),

    eventLabels: TRAFFIC_EVENT_LABELS,
  };
}

/* =========================================================
   TENANT ACTIVITY SEARCH + TIMELINE
========================================================= */

/**
 * Tenant list for the Activity tab: every tenant matching the
 * name/slug search with their login count, event count and last
 * activity stamped on, so the admin can spot who is engaged and
 * who has gone quiet.
 */
export async function getTenantActivitySearch({ query = "", limit = 50 } = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));

  const conditions = [];

  const params = [];

  const term = String(query || "").trim();

  if (term) {
    conditions.push(`(t.name ILIKE $1 OR t.slug ILIKE $1)`);

    params.push(`%${term}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const { rows } = await db.query(
    `
      SELECT
        t.id,
        t.name,
        t.slug,
        t.template,
        t.status,
        COUNT(a.id) FILTER (WHERE a."eventType" = 'login')::integer
          AS logins,
        COUNT(a.id)::integer AS events,
        MAX(a."createdAt") AS "lastActivityAt"
      FROM tenants t
      LEFT JOIN tenant_activity_events a ON a."tenantId" = t.id
      ${where}
      GROUP BY t.id
      ORDER BY "lastActivityAt" DESC NULLS LAST
      LIMIT $${params.length + 1}
    `,
    [...params, safeLimit],
  );

  return {
    tenants: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      template: row.template,
      status: row.status,
      logins: Number(row.logins || 0),
      events: Number(row.events || 0),
      lastActivityAt: row.lastActivityAt,
    })),
  };
}

/**
 * One tenant's activity timeline (newest first) plus their
 * interest summary - how often each event type happened - so the
 * admin sees at a glance which features a tenant is exploring.
 */
export async function getTenantActivityTimeline({
  tenantId,
  limit = 50,
  offset = 0,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const safeOffset = Math.max(0, Number(offset) || 0);

  const [timelineRows, countRows, summaryRows] = await Promise.all([
    db.query(
      `
        SELECT
          id, "eventType", "pagePath", detail, "actorName", "createdAt"
        FROM tenant_activity_events
        WHERE "tenantId" = $1
        ORDER BY "createdAt" DESC, id DESC
        LIMIT $2 OFFSET $3
      `,
      [tenantId, safeLimit, safeOffset],
    ),

    db.query(
      `
        SELECT COUNT(*)::integer AS total
        FROM tenant_activity_events
        WHERE "tenantId" = $1
      `,
      [tenantId],
    ),

    db.query(
      `
        SELECT
          "eventType",
          COUNT(*)::integer AS count
        FROM tenant_activity_events
        WHERE "tenantId" = $1
        GROUP BY "eventType"
        ORDER BY count DESC
      `,
      [tenantId],
    ),
  ]);

  return {
    entries: timelineRows.rows.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      pagePath: row.pagePath,
      detail: row.detail || null,
      actorName: row.actorName || null,
      createdAt: row.createdAt,
    })),

    total: Number(countRows.rows[0]?.total || 0),

    limit: safeLimit,

    offset: safeOffset,

    summary: summaryRows.rows.map((row) => ({
      eventType: row.eventType,
      count: Number(row.count || 0),
    })),

    eventTypes: Object.values(TENANT_ACTIVITY_EVENT_TYPES),

    eventLabels: TENANT_ACTIVITY_EVENT_LABELS,
  };
}

/**
 * Latest activity across all tenants - the "what is happening
 * right now" feed.
 */
export async function getRecentActivity({ limit = 20 } = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));

  const { rows } = await db.query(
    `
      SELECT
        a.id,
        a."tenantId" AS "tenantId",
        t.name AS "tenantName",
        t.slug AS "tenantSlug",
        a."eventType" AS "eventType",
        a."pagePath" AS "pagePath",
        a."actorName" AS "actorName",
        a."createdAt" AS "createdAt"
      FROM tenant_activity_events a
      INNER JOIN tenants t ON t.id = a."tenantId"
      ORDER BY a."createdAt" DESC, a.id DESC
      LIMIT $1
    `,
    [safeLimit],
  );

  return {
    entries: rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      tenantName: row.tenantName,
      tenantSlug: row.tenantSlug,
      eventType: row.eventType,
      pagePath: row.pagePath,
      actorName: row.actorName,
      createdAt: row.createdAt,
    })),

    eventLabels: TENANT_ACTIVITY_EVENT_LABELS,
  };
}

/* =========================================================
   TRAFFIC VISITORS (per unique viewer)
========================================================= */

/**
 * Unique page-view visitors in the window: one row per visitorId
 * with their view count, distinct pages, first/last seen time and
 * the geo label (country + timezone) and device recorded on their
 * most recent page view. Searchable by visitor id prefix or by a
 * page path they visited.
 */
export async function getTrafficVisitors({
  days = 14,
  query = "",
  limit = 50,
  offset = 0,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const windowDays = Math.min(90, Math.max(1, Number(days) || 14));

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const safeOffset = Math.max(0, Number(offset) || 0);

  const since = isoDaysAgo(windowDays);

  const term = String(query || "").trim();

  /*
   * A query matches the visitor id OR any page path that visitor
   * viewed - but the GROUP BY still spans all of that visitor's
   * rows so their counts stay correct.
   */
  const termFilter = term
    ? `AND (
        e."visitorId" ILIKE '%' || $2 || '%'
        OR EXISTS (
          SELECT 1 FROM platform_traffic_events p
          WHERE p."visitorId" = e."visitorId"
            AND p."eventType" = 'page_view'
            AND p."pagePath" ILIKE '%' || $2 || '%'
        )
      )`
    : "";

  const params = term ? [since, term] : [since];

  const base = `
    FROM platform_traffic_events e
    WHERE e."eventType" = 'page_view'
      AND e."visitorId" IS NOT NULL
      AND e."visitorId" <> ''
      AND e."createdAt" >= $1
      ${termFilter}
  `;

  const selectSql = `
    SELECT
      e."visitorId" AS "visitorId",
      COUNT(*)::integer AS views,
      COUNT(DISTINCT e."pagePath")::integer AS pages,
      MIN(e."createdAt") AS "firstSeenAt",
      MAX(e."createdAt") AS "lastSeenAt",
      (
        array_agg(e.country ORDER BY e."createdAt" DESC)
        FILTER (WHERE e.country IS NOT NULL)
      )[1] AS country,
      (
        array_agg(e.timezone ORDER BY e."createdAt" DESC)
        FILTER (WHERE e.timezone IS NOT NULL)
      )[1] AS timezone,
      (
        array_agg(e."deviceType" ORDER BY e."createdAt" DESC)
        FILTER (WHERE e."deviceType" IS NOT NULL)
      )[1] AS "deviceType"
    ${base}
    GROUP BY e."visitorId"
    ORDER BY "lastSeenAt" DESC
    LIMIT $${params.length + 1}
    OFFSET $${params.length + 2}
  `;

  const countSql = `
    SELECT COUNT(*)::integer AS total
    FROM (
      SELECT e."visitorId"
      ${base}
      GROUP BY e."visitorId"
    ) grouped
  `;

  const [rowsResult, countResult] = await Promise.all([
    db.query(selectSql, [...params, safeLimit, safeOffset]),
    db.query(countSql, params),
  ]);

  return {
    visitors: rowsResult.rows.map((row) => ({
      visitorId: row.visitorId,
      views: Number(row.views || 0),
      pages: Number(row.pages || 0),
      firstSeenAt: row.firstSeenAt,
      lastSeenAt: row.lastSeenAt,
      country: row.country || null,
      timezone: row.timezone || null,
      deviceType: row.deviceType || null,
    })),

    total: Number(countResult.rows[0]?.total || 0),

    limit: safeLimit,

    offset: safeOffset,

    days: windowDays,

    query: term,
  };
}

/**
 * One visitor's page-view timeline - every page they opened, when,
 * on which store, plus referrer and client ip. Sorted newest first.
 */
export async function getTrafficVisitorViews({
  visitorId,
  limit = 50,
  offset = 0,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const safeOffset = Math.max(0, Number(offset) || 0);

  const [rowsResult, countResult] = await Promise.all([
    db.query(
      `
        SELECT
          e.id,
          e."tenantSlug" AS "tenantSlug",
          e."tenantId" AS "tenantId",
          t.name AS "tenantName",
          e."pagePath" AS "pagePath",
          e."pageTitle" AS "pageTitle",
          e.referrer,
          e."deviceType" AS "deviceType",
          e."clientIp" AS "clientIp",
          e.country,
          e.timezone,
          e."userAgent" AS "userAgent",
          e."createdAt" AS "createdAt"
        FROM platform_traffic_events e
        LEFT JOIN tenants t ON t.slug = e."tenantSlug"
        WHERE e."visitorId" = $1
          AND e."eventType" = 'page_view'
        ORDER BY e."createdAt" DESC, e.id DESC
        LIMIT $2 OFFSET $3
      `,
      [visitorId, safeLimit, safeOffset],
    ),

    db.query(
      `
        SELECT COUNT(*)::integer AS total
        FROM platform_traffic_events
        WHERE "visitorId" = $1 AND "eventType" = 'page_view'
      `,
      [visitorId],
    ),
  ]);

  return {
    entries: rowsResult.rows.map((row) => ({
      id: row.id,
      tenantSlug: row.tenantSlug,
      tenantName: row.tenantName || row.tenantSlug || null,
      pagePath: row.pagePath,
      pageTitle: row.pageTitle,
      referrer: row.referrer,
      deviceType: row.deviceType,
      clientIp: row.clientIp,
      country: row.country,
      timezone: row.timezone,
      userAgent: row.userAgent,
      createdAt: row.createdAt,
    })),

    total: Number(countResult.rows[0]?.total || 0),

    limit: safeLimit,

    offset: safeOffset,

    visitorId,
  };
}