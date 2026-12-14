import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { verifyToken } from "@/lib/auth/auth";
import { businessSessionToken } from "@/lib/auth/session-cookies.mjs";

import { err, json, refuseBody } from "@/api/_lib/helpers";
import {
  TENANT_ACTIVITY_EVENT_TYPES,
  logTenantActivity,
} from "@/lib/platform/platform-analytics";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/* =========================================================
   POST /api/business/track

   Authenticated activity beacon for the business dashboard. The
   dashboard layout and feature pages fire page views and interest
   events (opening the plan chooser, opening a feature's settings)
   through here. Server-side events - logins, payments, feature
   requests - are written directly by their own routes instead.

   Tracking is best-effort: it must never fail the page that fired
   it, so auth failures are ignored silently and every write is
   fire-and-forget.
========================================================= */

const CLIENT_EVENT_TYPES = {
  page_view: TENANT_ACTIVITY_EVENT_TYPES.page_view,
  plan_chooser_open: TENANT_ACTIVITY_EVENT_TYPES.plan_chooser_open,
  feature_manage_open: TENANT_ACTIVITY_EVENT_TYPES.feature_manage_open,
  feature_interest: TENANT_ACTIVITY_EVENT_TYPES.feature_interest,
  dashboard_error: TENANT_ACTIVITY_EVENT_TYPES.dashboard_error,
};

const MAX_PAGE_PATH = 500;

function safeDetail(eventType, detail) {
  if (!detail || typeof detail !== "object") return null;

  if (eventType === "feature_manage_open" || eventType === "feature_interest") {
    const featureKey = String(detail.featureKey || "").slice(0, 80);
    return featureKey ? { featureKey } : null;
  }

  if (eventType === "dashboard_error") {
    const message = String(detail.message || "").replace(/\s+/g, " ").slice(0, 180);
    return message ? { message } : null;
  }

  return null;
}

export async function POST(request) {
  try {
    await ensureSchema();

    const { token } = businessSessionToken(request);

    const payload = token ? verifyToken(token) : null;

    if (!payload || !payload.userId || !payload.tenantId) {
      /* Unauthenticated - nothing to track. Return ok to keep the
         beacon fire-and-forget from the client's perspective. */
      return json({ ok: true });
    }

    const body = await request.json().catch(() => ({}));
    const invalid = refuseBody(privateBodies.track, body);
    if (invalid) return invalid;

    const eventType = String(body.eventType || "");

    if (!CLIENT_EVENT_TYPES[eventType]) {
      return json({ ok: false }, { status: 400 });
    }

    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT id, "tenantId" AS "tenantId", name
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [payload.userId],
    );

    const user = rows[0];

    if (!user || user.tenantId !== payload.tenantId) {
      return json({ ok: true });
    }

    await logTenantActivity({
      tenantId: user.tenantId,
      actorId: user.id,
      actorName: user.name || null,
      eventType,
      pagePath: String(body.pagePath || "").slice(0, MAX_PAGE_PATH),
      detail: safeDetail(eventType, body.detail),
    });

    return json({ ok: true });
  } catch (error) {
    console.error("Business tracking failed:", error);

    return json({ ok: true });
  }
}

export function GET() {
  return err("Method not allowed", 405);
}
