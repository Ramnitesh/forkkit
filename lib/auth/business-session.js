/*
 * The dashboard's sign-in as the browser keeps it. The token is in an HttpOnly
 * cookie; `indocia-token` holds only the word that tells the server to use it.
 */
import { COOKIE_SESSION } from "./session-cookies.mjs";

const TOKEN_KEY = "indocia-token";

export function storeBusinessSession() {
  localStorage.setItem(TOKEN_KEY, COOKIE_SESSION);
}

/**
 * Move a token stored before the cookie existed. Until this succeeds the
 * stored token keeps signing requests in.
 */
export async function moveStoredBusinessToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || token === COOKIE_SESSION) return;

  try {
    const response = await fetch("/api/business/session", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });

    /* Another sign-in or sign-out may have happened while this was in flight. */
    if (response.ok && localStorage.getItem(TOKEN_KEY) === token) storeBusinessSession();
  } catch {
    /* Offline: moved next time. */
  }
}

/** Ask the server to drop the cookie. Only it can. */
export function endBusinessSession() {
  fetch("/api/business/session", { method: "DELETE", keepalive: true }).catch(() => {});
}
