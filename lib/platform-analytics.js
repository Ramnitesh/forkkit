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
  signup_otp_sent: "signup_otp_sent",
  signup_verification_attempt: "signup_verification_attempt",
  signup_completed: "signup_completed",
  signup_failed: "signup_failed",
  search_query: "search_query",
};

export const TRAFFIC_EVENT_LABELS = {
  page_view: "Page view",
  login_attempt: "Login attempt",
  signup_attempt: "Signup attempt",
  signup_otp_sent: "Signup OTP sent",
  signup_verification_attempt: "Signup OTP verification started",
  signup_completed: "Signup completed",
  signup_failed: "Signup failed",
  search_query: "Catalog search",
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
  feature_interest: "feature_interest",
  dashboard_error: "dashboard_error",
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
  feature_interest: "Showed interest in a feature",
  dashboard_error: "Dashboard error",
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

function resolveTrafficSource(utmSource, referrer, siteHost) {
  const taggedSource = cleanText(utmSource, 100);
  if (taggedSource) return taggedSource.toLowerCase();
  if (!referrer) return "Direct";

  try {
    const hostname = new URL(referrer).hostname
      .toLowerCase()
      .replace(/^www\./, "");
    const currentHost = String(siteHost || "")
      .split(":")[0]
      .toLowerCase();
    if (currentHost && hostname === currentHost) return "Internal";
    if (/google\./.test(hostname)) return "Google";
    if (/bing\./.test(hostname)) return "Bing";
    if (/instagram\./.test(hostname)) return "Instagram";
    if (/facebook\.|fb\.com/.test(hostname)) return "Facebook";
    if (/youtube\./.test(hostname)) return "YouTube";
    if (/linkedin\./.test(hostname)) return "LinkedIn";
    if (/t\.co|x\.com|twitter\./.test(hostname)) return "X / Twitter";
    return hostname;
  } catch {
    return "Unknown";
  }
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
  siteHost = null,
  utmSource = null,
  utmMedium = null,
  utmCampaign = null,
  searchQuery = null,
  userAgent = null,
  deviceType = null,
  ip = null,
  timezone = null,
  country: locationCountry = null,
  city = null,
  region = null,
  /* Only signup events carry these; they let the platform follow up on an
     abandoned registration. Never sent by ordinary page-view beacons. */
  ownerName = null,
  ownerPhone = null,
}) {
  if (!eventType) return null;

  try {
    await ensureSchema();

    const db = getDb();

    const cleanTimezone = cleanText(timezone, 80);
    const cleanReferrer = cleanText(referrer, 500);
    const cleanUtmSource = cleanText(utmSource, 100);
    const source = resolveTrafficSource(
      cleanUtmSource,
      cleanReferrer,
      siteHost,
    );

    const cleanCity = cleanText(city, 100);
    const cleanRegion = cleanText(region, 100);
    const country =
      cleanText(locationCountry, 100) || countryFromTimezone(cleanTimezone);

    await db.query(
      `
        INSERT INTO platform_traffic_events (
          id, "visitorId", "tenantSlug", "tenantId", "eventType",
          "pagePath", "pageTitle", referrer, "userAgent", "deviceType",
          "clientIp", timezone, country, city, region, source, "utmSource", "utmMedium",
          "utmCampaign", "searchQuery", "ownerName", "ownerPhone", "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
      `,
      [
        uuid(),
        cleanText(visitorId, 200),
        cleanText(tenantSlug, 100),
        cleanText(tenantId, 100),
        cleanText(eventType, 50),
        cleanText(pagePath, 500),
        cleanText(pageTitle, 300),
        cleanReferrer,
        cleanText(userAgent, 500),
        cleanText(deviceType, 30),
        cleanText(ip, 64),
        cleanTimezone,
        country,
        cleanCity,
        cleanRegion,
        source,
        cleanUtmSource,
        cleanText(utmMedium, 100),
        cleanText(utmCampaign, 150),
        cleanText(searchQuery, 120),
        cleanText(ownerName, 120),
        cleanText(ownerPhone, 40),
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

function parseDateRange({ from, to, days = 14 } = {}) {
  const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
  const today = new Date().toISOString().slice(0, 10);
  const endDate = validDate(to) ? to : today;
  let startDate = validDate(from) ? from : null;

  if (!startDate) {
    const fallbackDays = Math.min(366, Math.max(1, Number(days) || 14));
    const start = new Date(`${endDate}T00:00:00.000Z`);
    start.setUTCDate(start.getUTCDate() - fallbackDays + 1);
    startDate = start.toISOString().slice(0, 10);
  }

  if (startDate > endDate) {
    throw new Error("Start date must be on or before end date.");
  }

  const rangeLength =
    Math.floor(
      (Date.parse(`${endDate}T00:00:00.000Z`) -
        Date.parse(`${startDate}T00:00:00.000Z`)) /
        86400000,
    ) + 1;
  if (rangeLength > 366) {
    throw new Error("Date ranges are limited to 366 days.");
  }

  const endExclusive = new Date(`${endDate}T00:00:00.000Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

  return {
    fromDate: startDate,
    toDate: endDate,
    from: `${startDate}T00:00:00.000Z`,
    to: endExclusive.toISOString(),
  };
}

function datesInRange(fromDate, toDate) {
  const dates = [];
  const cursor = new Date(`${fromDate}T00:00:00.000Z`);
  const end = new Date(`${toDate}T00:00:00.000Z`);

  while (cursor <= end && dates.length < 366) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

/**
 * Platform-level traffic summary over the last `days` days:
 * KPI counts, a per-day views/visitors series and the top
 * stores / pages / templates so the admin can see where the
 * traffic is coming from and who is browsing what.
 */
export async function getTrafficSummary({ days = 14, from, to } = {}) {
  await ensureSchema();

  const db = getDb();

  const range = parseDateRange({ from, to, days });

  const [
    kpiRows,
    dailyRows,
    storeRows,
    pageRows,
    templateRows,
    countryRows,
    sourceRows,
    searchRows,
    tenantDailyRows,
    sourceConversionRows,
    tenantErrorRows,
    featureInterestRows,
    signupDropOffRows,
  ] = await Promise.all([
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
              AS "signupAttempts",
            COUNT(*) FILTER (WHERE "eventType" = 'signup_completed')::integer
              AS "signupCompleted",
            COUNT(*) FILTER (WHERE "eventType" = 'signup_failed')::integer
              AS "signupFailed"
          FROM platform_traffic_events
          WHERE "createdAt" >= $1 AND "createdAt" < $2
        `,
      [range.from, range.to],
    ),

    /*
     * Per-day page views and unique visitors - filled to a
     * contiguous series in JS so the chart has no holes.
     */
    db.query(
      `
          SELECT
            "createdAt"::timestamp::date AS day,
            COUNT(*) FILTER (WHERE "eventType" = 'page_view')::integer AS views,
            COUNT(DISTINCT "visitorId") FILTER (WHERE "eventType" = 'page_view')::integer AS visitors,
            COUNT(*) FILTER (WHERE "eventType" = 'signup_attempt')::integer AS "signupAttempts"
          FROM platform_traffic_events
          WHERE "eventType" IN ('page_view', 'signup_attempt')
            AND "createdAt" >= $1 AND "createdAt" < $2
          GROUP BY "createdAt"::timestamp::date
          ORDER BY day
        `,
      [range.from, range.to],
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
            AND e."createdAt" >= $1 AND e."createdAt" < $2
          GROUP BY e."tenantSlug", t.name, t.template
          ORDER BY views DESC
          LIMIT 20
        `,
      [range.from, range.to],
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
            AND "createdAt" >= $1 AND "createdAt" < $2
          GROUP BY "pagePath"
          ORDER BY views DESC
          LIMIT 20
        `,
      [range.from, range.to],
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
            AND e."createdAt" >= $1 AND e."createdAt" < $2
          GROUP BY COALESCE(t.template, 'other')
          ORDER BY views DESC
        `,
      [range.from, range.to],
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
            AND "createdAt" >= $1 AND "createdAt" < $2
          GROUP BY COALESCE(country, 'Unknown')
          ORDER BY views DESC
        `,
      [range.from, range.to],
    ),

    db.query(
      `
          SELECT
            source,
            medium,
            campaign,
            COUNT(*)::integer AS views,
            COUNT(DISTINCT "visitorId")::integer AS visitors
          FROM (
            SELECT
              COALESCE(
                NULLIF(source, ''),
                NULLIF("utmSource", ''),
                NULLIF(regexp_replace(substring(referrer from '://([^/]+)'), '^www\\.', ''), ''),
                'Direct'
              ) AS source,
              NULLIF("utmMedium", '') AS medium,
              NULLIF("utmCampaign", '') AS campaign,
              "visitorId"
            FROM platform_traffic_events
            WHERE "eventType" = 'page_view'
              AND "createdAt" >= $1 AND "createdAt" < $2
          ) traffic_sources
          GROUP BY source, medium, campaign
          ORDER BY views DESC
          LIMIT 30
        `,
      [range.from, range.to],
    ),

    db.query(
      `
          SELECT
            lower(trim("searchQuery")) AS query,
            COUNT(*)::integer AS searches,
            COUNT(DISTINCT "visitorId")::integer AS visitors
          FROM platform_traffic_events
          WHERE "eventType" = 'search_query'
            AND "searchQuery" IS NOT NULL
            AND trim("searchQuery") <> ''
            AND "createdAt" >= $1 AND "createdAt" < $2
          GROUP BY lower(trim("searchQuery"))
          ORDER BY searches DESC
          LIMIT 50
        `,
      [range.from, range.to],
    ),

    db.query(
      `
          SELECT
            "createdAt"::timestamp::date AS day,
            COUNT(*)::integer AS events,
            COUNT(DISTINCT "tenantId")::integer AS tenants,
            COUNT(*) FILTER (WHERE "eventType" = 'login')::integer AS logins
          FROM tenant_activity_events
          WHERE "createdAt" >= $1 AND "createdAt" < $2
          GROUP BY "createdAt"::timestamp::date
          ORDER BY day
        `,
      [range.from, range.to],
    ),
    /* Source quality: visitors compared with actual signup progress. */
    db.query(
      `
        SELECT
          COALESCE(NULLIF(source, ''), 'Direct') AS source,
          COUNT(DISTINCT "visitorId") FILTER (WHERE "eventType" = 'page_view')::integer AS visitors,
          COUNT(DISTINCT "visitorId") FILTER (WHERE "eventType" = 'signup_attempt')::integer AS "signupStarts",
          COUNT(DISTINCT "visitorId") FILTER (WHERE "eventType" = 'signup_completed')::integer AS "signupCompleted"
        FROM platform_traffic_events
        WHERE "visitorId" IS NOT NULL AND "visitorId" <> ''
          AND "createdAt" >= $1 AND "createdAt" < $2
        GROUP BY COALESCE(NULLIF(source, ''), 'Direct')
        ORDER BY "signupCompleted" DESC, "signupStarts" DESC, visitors DESC
        LIMIT 12
      `,
      [range.from, range.to],
    ),
    /* Only genuine client dashboard errors appear in the attention queue. */
    db.query(
      `
        SELECT a."tenantId" AS "tenantId", t.name, t.slug,
          COUNT(*)::integer AS errors, MAX(a."pagePath") AS "lastPagePath",
          MAX(a."createdAt") AS "lastOccurredAt"
        FROM tenant_activity_events a
        INNER JOIN tenants t ON t.id = a."tenantId"
        WHERE a."eventType" = 'dashboard_error'
          AND a."createdAt" >= $1 AND a."createdAt" < $2
        GROUP BY a."tenantId", t.name, t.slug
        ORDER BY errors DESC, "lastOccurredAt" DESC
        LIMIT 10
      `,
      [range.from, range.to],
    ),
    /* Detail is parsed in JS so this works whether the database stores JSON or text. */
    db.query(
      `
        SELECT detail, "eventType", COUNT(*)::integer AS count
        FROM tenant_activity_events
        WHERE "eventType" IN ('feature_interest', 'feature_manage_open')
          AND "createdAt" >= $1 AND "createdAt" < $2
        GROUP BY detail, "eventType"
        ORDER BY count DESC
        LIMIT 30
      `,
      [range.from, range.to],
    ),
    /* Abandoned signups: visitors who progressed through signup but never
       completed a business in this window. Owner details are the values the
       visitor typed at signup, so the platform can follow up with them. */
    db.query(
      `
        WITH signup_events AS (
          SELECT *
          FROM platform_traffic_events
          WHERE "eventType" IN (
              'signup_attempt', 'signup_otp_sent',
              'signup_verification_attempt', 'signup_failed'
            )
            AND "visitorId" IS NOT NULL AND "visitorId" <> ''
            AND "createdAt" >= $1 AND "createdAt" < $2
        ),
        completed_visitors AS (
          SELECT DISTINCT "visitorId"
          FROM platform_traffic_events
          WHERE "eventType" = 'signup_completed'
            AND "visitorId" IS NOT NULL AND "visitorId" <> ''
            AND "createdAt" >= $1 AND "createdAt" < $2
        )
        SELECT
          e."visitorId" AS "visitorId",
          MAX(NULLIF(e."ownerName", '')) AS "ownerName",
          MAX(NULLIF(e."ownerPhone", '')) AS "ownerPhone",
          MAX(
            CASE e."eventType"
              WHEN 'signup_failed' THEN 4
              WHEN 'signup_verification_attempt' THEN 3
              WHEN 'signup_otp_sent' THEN 2
              ELSE 1
            END
          )::integer AS "stepRank",
          MIN(e."createdAt") AS "startedAt",
          MAX(e."createdAt") AS "lastAt",
          COUNT(*) FILTER (WHERE e."eventType" = 'signup_failed')::integer AS failures,
          COUNT(*) OVER()::integer AS total
        FROM signup_events e
        LEFT JOIN completed_visitors c ON c."visitorId" = e."visitorId"
        WHERE c."visitorId" IS NULL
        GROUP BY e."visitorId"
        ORDER BY "lastAt" DESC
        LIMIT 30
      `,
      [range.from, range.to],
    ),
  ]);

  const byDay = Object.fromEntries(
    dailyRows.rows.map((row) => [
      row.day instanceof Date
        ? row.day.toISOString().slice(0, 10)
        : String(row.day).slice(0, 10),
      {
        views: row.views,
        visitors: row.visitors,
        signupAttempts: row.signupAttempts,
      },
    ]),
  );

  const tenantActivityByDay = Object.fromEntries(
    tenantDailyRows.rows.map((row) => [
      row.day instanceof Date
        ? row.day.toISOString().slice(0, 10)
        : String(row.day).slice(0, 10),
      {
        tenantEvents: row.events,
        activeTenants: row.tenants,
        tenantLogins: row.logins,
      },
    ]),
  );

  const daily = datesInRange(range.fromDate, range.toDate).map((date) => ({
    date,
    views: byDay[date]?.views || 0,
    visitors: byDay[date]?.visitors || 0,
    signupAttempts: byDay[date]?.signupAttempts || 0,
    tenantEvents: tenantActivityByDay[date]?.tenantEvents || 0,
    activeTenants: tenantActivityByDay[date]?.activeTenants || 0,
    tenantLogins: tenantActivityByDay[date]?.tenantLogins || 0,
  }));

  return {
    days: daily.length,
    from: range.fromDate,
    to: range.toDate,

    kpis: {
      views: Number(kpiRows.rows[0]?.views || 0),
      visitors: Number(kpiRows.rows[0]?.visitors || 0),
      activeStores: Number(kpiRows.rows[0]?.activeStores || 0),
      loginAttempts: Number(kpiRows.rows[0]?.loginAttempts || 0),
      signupAttempts: Number(kpiRows.rows[0]?.signupAttempts || 0),
      signupCompleted: Number(kpiRows.rows[0]?.signupCompleted || 0),
      signupFailed: Number(kpiRows.rows[0]?.signupFailed || 0),
      todayViews: Number(kpiRows.rows[0]?.views || 0),
      todayVisitors: Number(kpiRows.rows[0]?.visitors || 0),
    },

    sourceConversion: sourceConversionRows.rows.map((row) => ({
      source: row.source || "Direct",
      visitors: Number(row.visitors || 0),
      signupStarts: Number(row.signupStarts || 0),
      signupCompleted: Number(row.signupCompleted || 0),
    })),

    attention: {
      tenantErrors: tenantErrorRows.rows.map((row) => ({
        tenantId: row.tenantId,
        name: row.name || row.slug,
        slug: row.slug,
        errors: Number(row.errors || 0),
        lastPagePath: row.lastPagePath || null,
        lastOccurredAt: row.lastOccurredAt,
      })),
      featureInterest: featureInterestRows.rows.reduce((items, row) => {
        let detail = row.detail;
        if (typeof detail === "string") {
          try { detail = JSON.parse(detail); } catch { detail = null; }
        }
        const featureKey = detail?.featureKey;
        if (!featureKey) return items;
        const existing = items.find((item) => item.featureKey === featureKey);
        if (existing) existing.count += Number(row.count || 0);
        else items.push({ featureKey, count: Number(row.count || 0) });
        return items;
      }, []).sort((a, b) => b.count - a.count).slice(0, 8),
      signupDropOffsCount: Number(signupDropOffRows.rows[0]?.total || 0),
      signupDropOffs: signupDropOffRows.rows.map((row) => {
        const stepRank = Number(row.stepRank || 1);
        const steps = {
          1: "Signup started",
          2: "OTP sent",
          3: "Verification started",
          4: "Signup failed",
        };

        return {
          visitorId: row.visitorId,
          ownerName: row.ownerName || "",
          ownerPhone: row.ownerPhone || "",
          stepRank,
          step: steps[stepRank] || "Signup started",
          startedAt: row.startedAt,
          lastAt: row.lastAt,
          failures: Number(row.failures || 0),
        };
      }),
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

    sources: sourceRows.rows.map((row) => ({
      source: row.source,
      medium: row.medium || null,
      campaign: row.campaign || null,
      views: Number(row.views || 0),
      visitors: Number(row.visitors || 0),
    })),

    searches: searchRows.rows.map((row) => ({
      query: row.query,
      searches: Number(row.searches || 0),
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
export async function getTenantActivitySearch({
  query = "",
  limit = 50,
  from,
  to,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const range = parseDateRange({ from, to });

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const term = String(query || "").trim();
  const params = [range.from, range.to];
  const termClause = term ? `AND (t.name ILIKE $3 OR t.slug ILIKE $3)` : "";
  if (term) params.push(`%${term}%`);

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
      LEFT JOIN tenant_activity_events a
        ON a."tenantId" = t.id
        AND a."createdAt" >= $1
        AND a."createdAt" < $2
      WHERE true ${termClause}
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
  from,
  to,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const safeOffset = Math.max(0, Number(offset) || 0);
  const range = parseDateRange({ from, to });

  const [timelineRows, countRows, summaryRows] = await Promise.all([
    db.query(
      `
        SELECT
          id, "eventType", "pagePath", detail, "actorName", "createdAt"
        FROM tenant_activity_events
        WHERE "tenantId" = $1
          AND "createdAt" >= $2 AND "createdAt" < $3
        ORDER BY "createdAt" DESC, id DESC
        LIMIT $4 OFFSET $5
      `,
      [tenantId, range.from, range.to, safeLimit, safeOffset],
    ),

    db.query(
      `
        SELECT COUNT(*)::integer AS total
        FROM tenant_activity_events
        WHERE "tenantId" = $1
          AND "createdAt" >= $2 AND "createdAt" < $3
      `,
      [tenantId, range.from, range.to],
    ),

    db.query(
      `
        SELECT
          "eventType",
          COUNT(*)::integer AS count
        FROM tenant_activity_events
        WHERE "tenantId" = $1
          AND "createdAt" >= $2 AND "createdAt" < $3
        GROUP BY "eventType"
        ORDER BY count DESC
      `,
      [tenantId, range.from, range.to],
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
export async function getRecentActivity({ limit = 20, from, to } = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const range = parseDateRange({ from, to });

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
      WHERE a."createdAt" >= $1 AND a."createdAt" < $2
      ORDER BY a."createdAt" DESC, a.id DESC
      LIMIT $3
    `,
    [range.from, range.to, safeLimit],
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
  from,
  to,
  query = "",
  limit = 50,
  offset = 0,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const range = parseDateRange({ from, to, days });

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const safeOffset = Math.max(0, Number(offset) || 0);

  const term = String(query || "").trim();

  /*
   * A query matches the visitor id OR any page path that visitor
   * viewed - but the GROUP BY still spans all of that visitor's
   * rows so their counts stay correct.
   */
  const termFilter = term
    ? `AND (
        e."visitorId" ILIKE '%' || $3 || '%'
        OR EXISTS (
          SELECT 1 FROM platform_traffic_events p
          WHERE p."visitorId" = e."visitorId"
            AND p."eventType" = 'page_view'
            AND p."pagePath" ILIKE '%' || $3 || '%'
        )
      )`
    : "";

  const params = term ? [range.from, range.to, term] : [range.from, range.to];

  const base = `
    FROM platform_traffic_events e
    WHERE e."visitorId" IS NOT NULL
      AND e."visitorId" <> ''
      AND e."createdAt" >= $1 AND e."createdAt" < $2
      ${termFilter}
  `;

  const selectSql = `
    SELECT
      e."visitorId" AS "visitorId",
      COUNT(*) FILTER (WHERE e."eventType" = 'page_view')::integer AS views,
      COUNT(DISTINCT e."pagePath") FILTER (WHERE e."eventType" = 'page_view')::integer AS pages,
      MIN(e."createdAt") AS "firstSeenAt",
      MAX(e."createdAt") AS "lastSeenAt",
      (
        array_agg(e.country ORDER BY e."createdAt" DESC)
        FILTER (WHERE e.country IS NOT NULL)
      )[1] AS country,
      (
        array_agg(e.city ORDER BY e."createdAt" DESC)
        FILTER (WHERE e.city IS NOT NULL)
      )[1] AS city,
      (
        array_agg(e.region ORDER BY e."createdAt" DESC)
        FILTER (WHERE e.region IS NOT NULL)
      )[1] AS region,
      (
        array_agg(e.timezone ORDER BY e."createdAt" DESC)
        FILTER (WHERE e.timezone IS NOT NULL)
      )[1] AS timezone,
      (
        array_agg(e."deviceType" ORDER BY e."createdAt" DESC)
        FILTER (WHERE e."deviceType" IS NOT NULL)
      )[1] AS "deviceType",
      (array_agg(e."eventType" ORDER BY e."createdAt" DESC))[1] AS "lastEventType",
      (array_agg(e.source ORDER BY e."createdAt" DESC)
        FILTER (WHERE e.source IS NOT NULL))[1] AS source,
      (array_agg(e."tenantSlug" ORDER BY e."createdAt" DESC)
        FILTER (WHERE e."tenantSlug" IS NOT NULL))[1] AS "tenantSlug"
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
      city: row.city || null,
      region: row.region || null,
      timezone: row.timezone || null,
      deviceType: row.deviceType || null,
      lastEventType: row.lastEventType || null,
      source: row.source || null,
      tenantSlug: row.tenantSlug || null,
    })),

    total: Number(countResult.rows[0]?.total || 0),

    limit: safeLimit,

    offset: safeOffset,

    days: datesInRange(range.fromDate, range.toDate).length,
    from: range.fromDate,
    to: range.toDate,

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
  from,
  to,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const safeOffset = Math.max(0, Number(offset) || 0);
  const range = parseDateRange({ from, to });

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
          e."eventType" AS "eventType",
          e.referrer,
          e."deviceType" AS "deviceType",
          e."clientIp" AS "clientIp",
          e.country,
          e.city,
          e.region,
          e.timezone,
          e."userAgent" AS "userAgent",
          e."createdAt" AS "createdAt"
        FROM platform_traffic_events e
        LEFT JOIN tenants t ON t.slug = e."tenantSlug"
        WHERE e."visitorId" = $1
          AND e."createdAt" >= $2 AND e."createdAt" < $3
        ORDER BY e."createdAt" DESC, e.id DESC
        LIMIT $4 OFFSET $5
      `,
      [visitorId, range.from, range.to, safeLimit, safeOffset],
    ),

    db.query(
      `
        SELECT COUNT(*)::integer AS total
        FROM platform_traffic_events
        WHERE "visitorId" = $1
          AND "createdAt" >= $2 AND "createdAt" < $3
      `,
      [visitorId, range.from, range.to],
    ),
  ]);

  return {
    entries: rowsResult.rows.map((row) => ({
      id: row.id,
      tenantSlug: row.tenantSlug,
      tenantName: row.tenantName || row.tenantSlug || null,
      pagePath: row.pagePath,
      pageTitle: row.pageTitle,
      eventType: row.eventType,
      referrer: row.referrer,
      deviceType: row.deviceType,
      clientIp: row.clientIp,
      country: row.country,
      city: row.city || null,
      region: row.region || null,
      timezone: row.timezone,
      userAgent: row.userAgent,
      createdAt: row.createdAt,
    })),

    total: Number(countResult.rows[0]?.total || 0),

    limit: safeLimit,

    offset: safeOffset,

    visitorId,
    from: range.fromDate,
    to: range.toDate,
  };
}

/** Export raw tenant activity for a selected period, newest first. */
export async function getTenantActivityExport({ query = "", from, to } = {}) {
  await ensureSchema();

  const db = getDb();
  const range = parseDateRange({ from, to });
  const term = String(query || "").trim();
  const params = [range.from, range.to];
  const searchClause = term ? `AND (t.name ILIKE $3 OR t.slug ILIKE $3)` : "";
  if (term) params.push(`%${term}%`);

  const { rows } = await db.query(
    `
      SELECT
        a.id,
        a."tenantId" AS "tenantId",
        t.name AS "tenantName",
        t.slug AS "tenantSlug",
        a."actorName" AS "actorName",
        a."eventType" AS "eventType",
        a."pagePath" AS "pagePath",
        a.detail,
        a."createdAt" AS "createdAt"
      FROM tenant_activity_events a
      INNER JOIN tenants t ON t.id = a."tenantId"
      WHERE a."createdAt" >= $1 AND a."createdAt" < $2
      ${searchClause}
      ORDER BY a."createdAt" DESC, a.id DESC
      LIMIT $${params.length + 1}
    `,
    [...params, 25001],
  );

  return {
    entries: rows.slice(0, 25000).map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      tenantName: row.tenantName,
      tenantSlug: row.tenantSlug,
      actorName: row.actorName,
      eventType: row.eventType,
      pagePath: row.pagePath,
      detail: row.detail || null,
      createdAt: row.createdAt,
    })),
    truncated: rows.length > 25000,
    from: range.fromDate,
    to: range.toDate,
  };
}
