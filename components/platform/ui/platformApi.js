"use client";

export function trackPlatformEvent(eventType, data = {}) {
  if (typeof window === "undefined") return;

  fetch("/api/platform/analytics", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      eventType,
      data,
      tenantId: data.tenantId,
      timestamp: Date.now(),
    }),
    cache: "no-store",
    credentials: "same-origin",
  }).catch((err) => {
    console.error("Failed to track platform event:", err);
  });
}

export async function platformApi(action, options = {}) {
  const { method = "GET", body, query = {}, signal, path } = options;

  // Include action in the JSON body for POST and PUT requests;
  // keep the query param for GET/other methods (server reads from body for POST/PUT).
  const bodyPost = ["POST", "PUT"].includes(method)
    ? { action, ...(body || {}) }
    : undefined;

  const params = new URLSearchParams();

  if (action) {
    params.set("action", action);
  }

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });

  const url = path || `/api/platform?${params.toString()}`;

  const headers = {};

  if (bodyPost) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    method,
    headers,
    body: bodyPost ? JSON.stringify(bodyPost) : undefined,
    cache: "no-store",
    credentials: "same-origin",
    signal,
  });

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (response.status === 401 || response.status === 403) {
    const refused = new Error(
      data.error || "You are not authorized to access the platform dashboard.",
    );
    refused.status = response.status;
    throw refused;
  }

  if (!response.ok) {
    /*
     * Platform actions not yet restored 404 (either Next's default route
     * 404, or an explicit "unknown action"). Degrade those gracefully so
     * unrelated pages keep rendering. Anything else is a real error the
     * caller should see.
     */
    if (response.status === 404) {
      data = {};
    } else {
      throw new Error(data.error || "Platform request failed.");
    }
  }

  return data;
}
