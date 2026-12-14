/*
 * Traffic and store analytics, and follow-ups. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import {
  getTrafficSummary,
  getTrafficVisitors,
  getTrafficVisitorViews,
  getTenantActivitySearch,
  getTenantActivityTimeline,
  getRecentActivity,
  getTenantActivityExport,
} from "@/lib/platform/platform-analytics";
import { getFollowupQueue, getFollowupDetail, addFollowupNote } from "@/lib/platform/platform-followups";
import { json } from "@/api/_lib/platform/shared";

export async function analyticsGet(context) {
  const { url, action, tenantId } = context;

  /* =====================================================
     ANALYTICS - TRAFFIC

     Platform-level visitor traffic: page views, unique visitors,
     login/signup attempts, top stores and pages. Answers "who,
     where and how many people are browsing the platform".
  ===================================================== */

  if (action === "analytics-traffic") {
    const result = await getTrafficSummary({
      days: url.searchParams.get("days") || 14,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
    });

    return json(result);
  }

  /* =====================================================
     ANALYTICS - UNIQUE VISITORS

     One row per unique page-view visitor in the window, with
     their geo label (country + timezone), device, view/pages
     counts and first/last seen times. Searchable by visitor id
     or page path.
  ===================================================== */

  if (action === "analytics-visitors") {
    const result = await getTrafficVisitors({
      days: url.searchParams.get("days") || 14,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
      query: url.searchParams.get("query") || "",
      limit: url.searchParams.get("limit") || 50,
      offset: url.searchParams.get("offset") || 0,
    });

    return json(result);
  }

  /* =====================================================
     ANALYTICS - ONE VISITOR'S VIEWS

     The full page-view timeline of a single unique visitor.
  ===================================================== */

  if (action === "analytics-visitor-views") {
    const visitorId = url.searchParams.get("visitorId");

    if (!visitorId) {
      return json({ error: "visitorId is required." }, 400);
    }

    const result = await getTrafficVisitorViews({
      visitorId,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
      limit: url.searchParams.get("limit") || 50,
      offset: url.searchParams.get("offset") || 0,
    });

    return json(result);
  }

  /* =====================================================
     ANALYTICS - TENANT ACTIVITY SEARCH

     Every tenant with their login count, event count and last
     activity, filtered by name/slug - the "which tenants are
     engaged and how much" view.
  ===================================================== */

  if (action === "analytics-tenants") {
    const result = await getTenantActivitySearch({
      query: url.searchParams.get("query") || "",
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
      limit: url.searchParams.get("limit") || 50,
    });

    return json(result);
  }

  /* =====================================================
     ANALYTICS - ONE TENANT'S TIMELINE

     Full activity timeline for a single tenant plus their
     interest summary (how often each event type happened).
  ===================================================== */

  if (action === "analytics-tenant-activity") {
    const tenantId = url.searchParams.get("tenantId");

    if (!tenantId) {
      return json({ error: "tenantId is required." }, 400);
    }

    const result = await getTenantActivityTimeline({
      tenantId,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
      limit: url.searchParams.get("limit") || 50,
      offset: url.searchParams.get("offset") || 0,
    });

    return json(result);
  }

  if (action === "analytics-tenant-activity-export") {
    const result = await getTenantActivityExport({
      query: url.searchParams.get("query") || "",
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
    });

    return json(result);
  }

  /* =====================================================
     ANALYTICS - RECENT ACTIVITY

     The latest tenant activity across all tenants - "what is
     happening right now" feed.
  ===================================================== */

  if (action === "analytics-recent") {
    const result = await getRecentActivity({
      limit: url.searchParams.get("limit") || 20,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
    });

    return json(result);
  }

  if (action === "followups") {
    const q = url.searchParams.get("q") || "";
    const filter = url.searchParams.get("filter") || "open";
    const limit = url.searchParams.get("limit") || 300;

    const result = await getFollowupQueue({ q, filter, limit });

    return json(result);
  }

  if (action === "followup-detail") {
    const tenantId = url.searchParams.get("tenantId");

    if (!tenantId) {
      return json({ error: "tenantId is required." }, 400);
    }

    const result = await getFollowupDetail({ tenantId });

    return json(result);
  }
}

export async function analyticsPost(context) {
  const { body, auth, action, tenantId } = context;

  if (action === "add-followup-note") {
    const { tenantId, note, status } = body || {};

    if (!tenantId) {
      return json(
        { error: "tenantId is required." },
        400,
      );
    }

    if (!note || !String(note).trim()) {
      return json(
        { error: "Discussion note is required." },
        400,
      );
    }

    const result = await addFollowupNote({
      tenantId,
      note: String(note).trim(),
      status: status || "open",
      createdBy: auth.user?.id || auth.user?.email || null,
      createdByName: auth.user?.name || null,
    });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    return json({ success: true, note: result.note }, 201);
  }
}
