import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { getTenantAccess } from "@/lib/auth/tenant-access";
import { verifyToken } from "@/lib/auth/auth";
import { customerSessionToken } from "@/lib/auth/session-cookies.mjs";
import { logVisit, purgeOldActivity } from "@/lib/business/customer-activity";

import { json } from "@/api/_lib/helpers";

/**
 * POST /api/public/track
 *
 * Storefront page-view beacon. Best-effort: it must never surface an
 * error to the visitor, so every failure still answers `{ ok: true }`.
 *
 * Body: { slug, path, referrer?, sessionId? }
 *
 * Visitor identity is an anonymous `indocia_vid` cookie minted here on
 * first sight. When the request carries a logged-in customer token, the
 * visit is also tied to that customerId - that is what lets the business
 * see "named customer opened the store" on top of raw traffic.
 */

const VISITOR_COOKIE = "indocia_vid";

const VISITOR_COOKIE_MAX_AGE = 90 * 24 * 60 * 60; /* 90 days */

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));

    const slug = String(body?.slug || "").trim();

    if (!slug) return json({ ok: true });

    await ensureSchema();

    const db = getDb();

    const { rows: tenantRows } = await db.query(
      `SELECT id FROM tenants WHERE slug = $1 LIMIT 1`,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) return json({ ok: true });

    /* A suspended store is closed - nothing to track. */
    const access = await getTenantAccess(tenant.id);

    if (access?.status === "suspended") return json({ ok: true });

    /* Anonymous visitor id, minted on first sight. */
    let visitorId = request.cookies.get(VISITOR_COOKIE)?.value || null;

    let isNewVisitor = false;

    if (!visitorId) {
      visitorId = uuid();

      isNewVisitor = true;
    }

    /* Soft customer link: only if a valid customer token for this tenant. */
    let customerId = null;

    try {
      const payload = verifyToken(customerSessionToken(request).token);

      if (
        payload &&
        payload.role === "customer" &&
        payload.customerId &&
        payload.tenantId === tenant.id
      ) {
        customerId = payload.customerId;
      }
    } catch {
      /* ignore - anonymous visit */
    }

    await logVisit({
      tenantId: tenant.id,
      visitorId,
      sessionId: body?.sessionId ? String(body.sessionId).slice(0, 64) : null,
      customerId,
      path: body?.path ? String(body.path) : null,
      referrer: body?.referrer ? String(body.referrer) : null,
      request,
    });

    /* No cron in this app: prune old rows opportunistically. */
    if (Math.random() < 1 / 500) {
      await purgeOldActivity(db);
    }

    const response = json({ ok: true });

    if (isNewVisitor) {
      response.cookies.set(VISITOR_COOKIE, visitorId, {
        httpOnly: false,
        sameSite: "lax",
        path: "/",
        maxAge: VISITOR_COOKIE_MAX_AGE,
      });
    }

    return response;
  } catch (error) {
    console.error("Visit tracking failed:", error);

    /* Never break the storefront for analytics. */
    return json({ ok: true });
  }
}
