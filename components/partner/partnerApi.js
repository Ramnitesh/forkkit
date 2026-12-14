"use client";

export const PARTNER_TOKEN_KEY = "indocia-partner-token";
export const PARTNER_USER_KEY = "indocia-partner-account";
export const PARTNER_PLAN_KEY = "indocia-partner-plan-seen";

export function getStoredPartner() {
  if (typeof window === "undefined") return null;

  try {
    const raw = localStorage.getItem(PARTNER_USER_KEY);

    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* The token itself is in an HttpOnly cookie; only the profile is kept here. */
export function storePartnerSession(account) {
  localStorage.removeItem(PARTNER_TOKEN_KEY);
  localStorage.setItem(PARTNER_USER_KEY, JSON.stringify(account));
}

/** Signs out. False if the server could not be told to drop the cookie. */
export async function clearPartnerSession() {
  let signedOut = false;

  try {
    signedOut = (await fetch("/api/partner/session", { method: "DELETE" })).ok;
  } catch {
    signedOut = false;
  }

  localStorage.removeItem(PARTNER_TOKEN_KEY);
  localStorage.removeItem(PARTNER_USER_KEY);

  /* A fresh sign-in is a fresh session, so the "refer & earn" highlight is
   * due again on the next dashboard load. */
  localStorage.removeItem(PARTNER_PLAN_KEY);

  return signedOut;
}

let moving = null;

/*
 * Sessions from before the cookie kept the token in localStorage. Move it once;
 * returns the token only if that failed, so the call can still send it.
 */
function moveStoredToken() {
  const token = localStorage.getItem(PARTNER_TOKEN_KEY);

  if (!token) return Promise.resolve(null);

  moving ??= fetch("/api/partner/session", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  })
    .then((response) => {
      if (!response.ok && response.status !== 401) return token;
      localStorage.removeItem(PARTNER_TOKEN_KEY);
      return null;
    })
    .catch(() => token)
    .finally(() => {
      moving = null;
    });

  return moving;
}

/**
 * Thin fetch wrapper for /api/partner/*, mirroring platformApi() but for
 * the partner-portal session.
 */
export async function partnerApi(path, options = {}) {
  const { method = "GET", body, query = {}, signal } = options;

  const params = new URLSearchParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });

  const qs = params.toString();

  const url = `/api/partner/${path}${qs ? `?${qs}` : ""}`;

  const storedToken = await moveStoredToken();
  const headers = storedToken ? { Authorization: `Bearer ${storedToken}` } : {};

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
    await clearPartnerSession();

    if (typeof window !== "undefined") {
      window.location.href = "/partner/login";
    }

    throw Object.assign(new Error("Session expired. Please sign in again."), { status: 401 });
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
