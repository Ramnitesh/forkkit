"use client";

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

export async function platformApi(action, options = {}) {
  const token = getPlatformToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const { method = "GET", body, query = {}, signal, path } = options;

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

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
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
