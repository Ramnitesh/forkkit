import { NextResponse } from "next/server";

import { TRAFFIC_EVENT_TYPES, logTrafficEvent } from "@/lib/platform/platform-analytics";
import { clientIpFromRequest, locationFromRequest } from "@/lib/core/geo";

/* =========================================================
   POST /api/track

   Anonymous traffic beacon fired by the storefront and platform
   marketing pages. No auth; the visitor id is a random UUID the
   client keeps in localStorage, so unique-visitor counts are an
   approximation per device. Signup events may include the owner's
   self-typed name and phone for drop-off follow-up. The only shape
   allowed is a small whitelist of event types; everything is
   clamped, validated and best-effort so tracking can never slow
   or break a page.
========================================================= */

const MAX_PAGE_PATH = 500;
const MAX_PAGE_TITLE = 300;
const MAX_SLUG = 100;

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));

    const eventType = String(body.eventType || "");

    if (!TRAFFIC_EVENT_TYPES[eventType]) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const headers = request.headers;
    const timezone = String(body.timezone || "").slice(0, 80);
    const location = locationFromRequest(request, timezone);

    const referrer = String(
      body.referrer || headers.get("referer") || headers.get("referrer") || "",
    );

    const userAgent = String(headers.get("user-agent") || "");

    const ua = userAgent.toLowerCase();

    let deviceType = "desktop";

    if (/mobile|android|iphone|ipad/i.test(ua)) {
      deviceType = "mobile";
    } else if (/tablet|ipad/i.test(ua)) {
      deviceType = "tablet";
    } else if (
      /bot|crawler|spider|slurp|bingpreview|facebookexternalhit/i.test(ua)
    ) {
      deviceType = "bot";
    }

    await logTrafficEvent({
      visitorId: String(body.visitorId || "").slice(0, 200),
      tenantSlug: String(body.tenantSlug || "").slice(0, MAX_SLUG),
      tenantId: String(body.tenantId || "").slice(0, 100),
      eventType,
      pagePath: String(body.pagePath || "").slice(0, MAX_PAGE_PATH),
      pageTitle: String(body.pageTitle || "").slice(0, MAX_PAGE_TITLE),
      referrer,
      siteHost: headers.get("host") || "",
      utmSource: String(body.utmSource || "").slice(0, 100),
      utmMedium: String(body.utmMedium || "").slice(0, 100),
      utmCampaign: String(body.utmCampaign || "").slice(0, 150),
      searchQuery: String(body.searchQuery || "").slice(0, 120),
      userAgent,
      deviceType,
      ip: clientIpFromRequest(request),
      timezone,
      country: location.country,
      city: location.city,
      region: location.region,
      ownerName: String(body.ownerName || "").slice(0, 120),
      ownerPhone: String(body.ownerPhone || "").slice(0, 40),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Tracking beacon failed:", error);

    /* Tracking must never break the page that fired it. */
    return NextResponse.json({ ok: true });
  }
}
