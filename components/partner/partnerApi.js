"use client";

export const PARTNER_TOKEN_KEY = "indocia-partner-token";
export const PARTNER_USER_KEY = "indocia-partner-account";
export const PARTNER_PLAN_KEY = "indocia-partner-plan-seen";

export function getPartnerToken() {
  if (typeof window === "undefined") return null;

  return localStorage.getItem(PARTNER_TOKEN_KEY);
}

export function getStoredPartner() {
  if (typeof window === "undefined") return null;

  try {
    const raw = localStorage.getItem(PARTNER_USER_KEY);

    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function storePartnerSession(token, account) {
  localStorage.setItem(PARTNER_TOKEN_KEY, token);
  localStorage.setItem(PARTNER_USER_KEY, JSON.stringify(account));
}

export function clearPartnerSession() {
  localStorage.removeItem(PARTNER_TOKEN_KEY);
  localStorage.removeItem(PARTNER_USER_KEY);

  /* A fresh sign-in is a fresh session, so the "refer & earn" highlight is
   * due again on the next dashboard load. */
  localStorage.removeItem(PARTNER_PLAN_KEY);
}

/**
 * Thin fetch wrapper for /api/partner/*, mirroring platformApi() but for
 * the partner-portal token.
 */
export async function partnerApi(path, options = {}) {
  const token = getPartnerToken();

  if (!token) {
    throw new Error("Please sign in to the partner portal.");
  }

  const { method = "GET", body, query = {}, signal } = options;

  const params = new URLSearchParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });

  const qs = params.toString();

  const url = `/api/partner/${path}${qs ? `?${qs}` : ""}`;

  const headers = { Authorization: `Bearer ${token}` };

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

  if (response.status === 401) {
    clearPartnerSession();

    if (typeof window !== "undefined") {
      window.location.href = "/partner/login";
    }

    throw new Error("Session expired. Please sign in again.");
  }

  if (!response.ok) {
    const message =
      data?.error ||
      data?.message ||
      `Partner request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}
