/*
 * The event catalog, and recording traffic and store activity. Tracking is
 * best-effort: it never fails a request.
 */
import { v4 as uuid } from "uuid";
import { getDb, ensureSchema } from "../core/mongodb.js";
import { countryFromTimezone } from "../core/geo.js";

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
  feature_activated: "feature_activated",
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
  feature_activated: "Added a free feature",
  feature_deactivated: "Turned off a feature",
  free_plan_activated: "Activated the free plan",
};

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
    /* Whole domains only: "flipkart.com" also contains "t.co". */
    if (/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(hostname)) return "X / Twitter";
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
