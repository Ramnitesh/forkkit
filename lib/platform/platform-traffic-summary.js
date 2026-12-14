/*
 * The platform traffic summary: totals, the daily series and the top lists.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { TRAFFIC_EVENT_TYPES, TRAFFIC_EVENT_LABELS } from "./platform-event-log.js";
import { parseDateRange, datesInRange } from "./platform-date-range.js";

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
