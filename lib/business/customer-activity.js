import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb";
import { indiaWindowStart } from "../core/india-time.mjs";

/* =========================================================
   CUSTOMER ACTIVITY (logins, login attempts, storefront visits)

   Two append-only streams behind the admin Activity page:

     - customer_auth_events: every storefront OTP request, successful
       login and failed verification, keyed by phone.
     - storefront_visits: one row per storefront page view, keyed by an
       anonymous visitor cookie and - once the visitor logs in - by
       customerId.

   Writes are best-effort by design, exactly like lib/orders/order-events.js:
   analytics must never fail or block a login or a page load. Raw rows
   are purged after RETENTION_DAYS.
========================================================= */

export const AUTH_EVENT_TYPES = {
  otp_requested: "otp_requested",
  login_success: "login_success",
  login_failed: "login_failed",
};

/** How long raw login / visit rows are kept before purging. */
export const RETENTION_DAYS = 90;

/** The ranges the admin page offers. */
export const ACTIVITY_RANGES = [1, 7, 30, 90];

/* =========================================================
   REQUEST PARSING
   ========================================================= */

/** Best-effort client IP from the proxy headers Render sets. */
export function getClientIp(request) {
  try {
    const forwarded = request?.headers?.get?.("x-forwarded-for");

    if (forwarded) {
      return String(forwarded).split(",")[0].trim() || null;
    }

    return request?.headers?.get?.("x-real-ip") || null;
  } catch {
    return null;
  }
}

/** Coarse device class from the user agent (not a precise fingerprint). */
export function parseDevice(userAgent) {
  const ua = String(userAgent || "").toLowerCase();

  if (!ua) return null;

  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(ua)) {
    return "tablet";
  }

  if (/mobi|iphone|ipod|android|blackberry|windows phone/.test(ua)) {
    return "mobile";
  }

  return "desktop";
}

function userAgentOf(request) {
  try {
    return request?.headers?.get?.("user-agent") || null;
  } catch {
    return null;
  }
}

/* =========================================================
   WRITE
   ========================================================= */

/**
 * Record one auth event. Never throws.
 *
 * @param {object} input
 * @param {string} input.tenantId
 * @param {string} input.eventType   - one of AUTH_EVENT_TYPES.
 * @param {string} [input.customerId]
 * @param {string} [input.phone]
 * @param {string} [input.reason]    - why a login failed.
 * @param {object} [input.request]   - NextRequest, for ip / user agent.
 */
export async function logAuthEvent({
  tenantId,
  eventType,
  customerId = null,
  phone = null,
  reason = null,
  request = null,
}) {
  if (!tenantId || !eventType) return;

  try {
    await ensureSchema();

    const db = getDb();

    await db.query(
      `
        INSERT INTO customer_auth_events (
          id,
          "tenantId",
          "customerId",
          phone,
          "eventType",
          reason,
          ip,
          "userAgent",
          "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        uuid(),
        tenantId,
        customerId,
        phone ? String(phone) : null,
        eventType,
        reason ? String(reason).slice(0, 300) : null,
        getClientIp(request),
        userAgentOf(request),
        new Date().toISOString(),
      ],
    );
  } catch (error) {
    console.error("Customer auth event logging failed:", error);
  }
}

/**
 * Record one storefront page view. Never throws.
 *
 * @param {object} input
 * @param {string} input.tenantId
 * @param {string} [input.visitorId]
 * @param {string} [input.sessionId]
 * @param {string} [input.customerId]
 * @param {string} [input.path]
 * @param {string} [input.referrer]
 * @param {object} [input.request]
 */
export async function logVisit({
  tenantId,
  visitorId = null,
  sessionId = null,
  customerId = null,
  path = null,
  referrer = null,
  request = null,
}) {
  if (!tenantId) return;

  try {
    await ensureSchema();

    const db = getDb();

    const userAgent = userAgentOf(request);

    await db.query(
      `
        INSERT INTO storefront_visits (
          id,
          "tenantId",
          "visitorId",
          "sessionId",
          "customerId",
          path,
          referrer,
          "userAgent",
          device,
          "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `,
      [
        uuid(),
        tenantId,
        visitorId || null,
        sessionId || null,
        customerId || null,
        path ? String(path).slice(0, 400) : null,
        referrer ? String(referrer).slice(0, 400) : null,
        userAgent ? String(userAgent).slice(0, 500) : null,
        parseDevice(userAgent),
        new Date().toISOString(),
      ],
    );
  } catch (error) {
    console.error("Storefront visit logging failed:", error);
  }
}

/* =========================================================
   READ (admin Activity page)
   ========================================================= */

function emptyActivity(days, limit) {
  return {
    days,
    limit,
    kpis: {
      logins: 0,
      loginsToday: 0,
      uniqueCustomers: 0,
      otpRequested: 0,
      failed: 0,
      visits: 0,
      visitsToday: 0,
      uniqueVisitors: 0,
    },
    recentLogins: [],
    failedAttempts: [],
    recentVisitors: [],
    topPages: [],
    topReferrers: [],
  };
}

function startOfTodayIso() {
  const d = new Date();

  d.setHours(0, 0, 0, 0);

  return d.toISOString();
}

/**
 * Everything the Activity page renders for one tenant, within `days`.
 */
export async function getCustomerActivity({ tenantId, days = 7, limit = 50 } = {}) {
  const safeDays = ACTIVITY_RANGES.includes(Number(days)) ? Number(days) : 7;

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);

  if (!tenantId) return emptyActivity(safeDays, safeLimit);

  await ensureSchema();

  const db = getDb();

  const since = indiaWindowStart(safeDays);

  const todayStart = startOfTodayIso();

  const { rows: authKpi } = await db.query(
    `
      SELECT
        COUNT(*) FILTER (WHERE "eventType" = 'login_success')::int AS logins,
        COUNT(*) FILTER (
          WHERE "eventType" = 'login_success' AND "createdAt" >= $2
        )::int AS "loginsToday",
        COUNT(DISTINCT COALESCE("customerId", phone)) FILTER (
          WHERE "eventType" = 'login_success'
        )::int AS "uniqueCustomers",
        COUNT(*) FILTER (WHERE "eventType" = 'otp_requested')::int AS "otpRequested",
        COUNT(*) FILTER (WHERE "eventType" = 'login_failed')::int AS failed
      FROM customer_auth_events
      WHERE "tenantId" = $1 AND "createdAt" >= $3
    `,
    [tenantId, todayStart, since],
  );

  const { rows: visitKpi } = await db.query(
    `
      SELECT
        COUNT(*)::int AS visits,
        COUNT(*) FILTER (WHERE "createdAt" >= $2)::int AS "visitsToday",
        COUNT(DISTINCT "visitorId")::int AS "uniqueVisitors"
      FROM storefront_visits
      WHERE "tenantId" = $1 AND "createdAt" >= $3
    `,
    [tenantId, todayStart, since],
  );

  const { rows: recentLogins } = await db.query(
    `
      SELECT
        e.id,
        e.phone,
        e."customerId",
        e.ip,
        e."userAgent",
        e."createdAt",
        c.name AS "customerName"
      FROM customer_auth_events e
      LEFT JOIN customers c ON c.id = e."customerId"
      WHERE e."tenantId" = $1
        AND e."eventType" = 'login_success'
        AND e."createdAt" >= $2
      ORDER BY e."createdAt" DESC
      LIMIT $3
    `,
    [tenantId, since, safeLimit],
  );

  const { rows: failedAttempts } = await db.query(
    `
      SELECT id, phone, "customerId", reason, ip, "userAgent", "createdAt"
      FROM customer_auth_events
      WHERE "tenantId" = $1
        AND "eventType" = 'login_failed'
        AND "createdAt" >= $2
      ORDER BY "createdAt" DESC
      LIMIT $3
    `,
    [tenantId, since, safeLimit],
  );

  const { rows: recentVisitors } = await db.query(
    `
      SELECT *
      FROM (
        SELECT DISTINCT ON (v."visitorId")
          v."visitorId",
          v."customerId",
          v.path,
          v.referrer,
          v.device,
          v."createdAt",
          c.name AS "customerName",
          c.phone AS "customerPhone"
        FROM storefront_visits v
        LEFT JOIN customers c ON c.id = v."customerId"
        WHERE v."tenantId" = $1
          AND v."createdAt" >= $2
          AND v."visitorId" IS NOT NULL
        ORDER BY v."visitorId", v."createdAt" DESC
      ) t
      ORDER BY t."createdAt" DESC
      LIMIT $3
    `,
    [tenantId, since, safeLimit],
  );

  const { rows: topPages } = await db.query(
    `
      SELECT
        path,
        COUNT(*)::int AS views,
        COUNT(DISTINCT "visitorId")::int AS visitors
      FROM storefront_visits
      WHERE "tenantId" = $1
        AND "createdAt" >= $2
        AND path IS NOT NULL
      GROUP BY path
      ORDER BY views DESC
      LIMIT 10
    `,
    [tenantId, since],
  );

  const { rows: topReferrers } = await db.query(
    `
      SELECT referrer, COUNT(*)::int AS hits
      FROM storefront_visits
      WHERE "tenantId" = $1
        AND "createdAt" >= $2
        AND referrer IS NOT NULL
        AND referrer <> ''
      GROUP BY referrer
      ORDER BY hits DESC
      LIMIT 10
    `,
    [tenantId, since],
  );

  const auth = authKpi[0] || {};

  const visits = visitKpi[0] || {};

  return {
    days: safeDays,
    limit: safeLimit,
    kpis: {
      logins: Number(auth.logins || 0),
      loginsToday: Number(auth.loginsToday || 0),
      uniqueCustomers: Number(auth.uniqueCustomers || 0),
      otpRequested: Number(auth.otpRequested || 0),
      failed: Number(auth.failed || 0),
      visits: Number(visits.visits || 0),
      visitsToday: Number(visits.visitsToday || 0),
      uniqueVisitors: Number(visits.uniqueVisitors || 0),
    },
    recentLogins,
    failedAttempts,
    recentVisitors,
    topPages,
    topReferrers,
  };
}

/* =========================================================
   RETENTION
   ========================================================= */

/**
 * Delete login / visit rows older than RETENTION_DAYS.
 *
 * There is no cron in this app, so this runs opportunistically from the
 * activity read/write paths. Safe to call concurrently - it is a plain
 * time-bounded delete.
 */
export async function purgeOldActivity(db, days = RETENTION_DAYS) {
  try {
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();

    await db.query(`DELETE FROM customer_auth_events WHERE "createdAt" < $1`, [
      cutoff,
    ]);

    await db.query(`DELETE FROM storefront_visits WHERE "createdAt" < $1`, [
      cutoff,
    ]);
  } catch (error) {
    console.error("Activity purge failed:", error);
  }
}
