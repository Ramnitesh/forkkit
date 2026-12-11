"use client";

import { trackTenantEvent } from "./eventTracking";

export function getPlatformToken() {
  if (typeof window === "undefined") return null;

  return localStorage.getItem("indocia-token");
}

export function getStoredUser() {
  if (typeof window === "undefined") return null;

  try {
    const rawUser =
      localStorage.getItem("indocia-user") ||
      localStorage.getItem("user") ||
      localStorage.getItem("current-user");

    if (!rawUser) return null;

    return JSON.parse(rawUser);
  } catch (error) {
    console.error("Unable to read logged-in user:", error);
    return null;
  }
}

function getTrackingContext() {
  const user = getStoredUser();
  return {
    userId: user?.id || user?.userId || null,
    role: user?.role || null,
  };
}

export function trackPlatformEvent(eventType, data = {}) {
  if (typeof window === "undefined") return;

  const context = getTrackingContext();
  const token = getPlatformToken();
  if (!token) return;
  
  // Send to analytics endpoint
  fetch("/api/platform/analytics", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      eventType,
      data,
      tenantId: data.tenantId,
      userId: context.userId,
      timestamp: Date.now(),
    }),
    cache: "no-store",
  }).catch((err) => {
    console.error("Failed to track platform event:", err);
  });
}

export async function platformApi(action, options = {}) {
  const token = getPlatformToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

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

  const headers = {
    Authorization: `Bearer ${token}`,
  };

  if (bodyPost) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    method,
    headers,
    body: bodyPost ? JSON.stringify(bodyPost) : undefined,
    cache: "no-store",
    signal,
  });

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      data.error || "You are not authorized to access the platform dashboard.",
    );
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
