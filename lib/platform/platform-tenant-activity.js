/*
 * What stores did: search, timeline, recent feed and export.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { TENANT_ACTIVITY_EVENT_TYPES, TENANT_ACTIVITY_EVENT_LABELS } from "./platform-event-log.js";
import { parseDateRange } from "./platform-date-range.js";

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
