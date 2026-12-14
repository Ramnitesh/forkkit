import { createId } from "@/lib/core/id";

const VISITOR_KEY = "indocia-visitor-id";
const ATTRIBUTION_KEY = "indocia-first-touch";

export function getVisitorId() {
  try {
    let id = window.localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = createId();
      window.localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    try {
      return createId();
    } catch {
      return `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
  }
}

export function getFirstTouchAttribution() {
  try {
    const stored = window.localStorage.getItem(ATTRIBUTION_KEY);
    if (stored) return JSON.parse(stored);

    const params = new URLSearchParams(window.location.search);
    const attribution = {
      referrer: document.referrer || "",
      utmSource: params.get("utm_source") || "",
      utmMedium: params.get("utm_medium") || "",
      utmCampaign: params.get("utm_campaign") || "",
    };

    window.localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attribution));
    return attribution;
  } catch {
    return { referrer: "", utmSource: "", utmMedium: "", utmCampaign: "" };
  }
}

export function sendVisitorEvent(eventType, details = {}) {
  return fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventType, ...details }),
    keepalive: true,
  }).catch(() => {});
}
