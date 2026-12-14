/*
 * Traffic by unique visitor, and one visitor's page timeline.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { parseDateRange, datesInRange } from "./platform-date-range.js";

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
