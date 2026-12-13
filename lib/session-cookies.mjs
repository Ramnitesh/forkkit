/*
 * Sign-in tokens in HttpOnly cookies, one cookie per audience.
 * See docs/security/session-cookie-plan.md.
 */
export const PARTNER_SESSION_COOKIE = "indocia-partner-session";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Whether a browser sent this request from our own pages. SameSite is not
 * enough: every store subdomain counts as the same site as the main domain.
 */
export function isSameOrigin(request) {
  /* Set by the browser itself; a page cannot forge it. */
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin";

  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export function readCookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim() || null;
    }
  }
  return null;
}

/**
 * The token a request signs in with: the Authorization header if it has one,
 * else the audience's cookie. `refused` is true for a cookie-signed write that
 * did not come from our own pages.
 */
export function sessionToken(request, cookieName) {
  const header = request.headers.get("authorization") || "";
  if (header.startsWith("Bearer ")) return { token: header.slice(7), refused: false };

  const token = readCookie(request, cookieName);
  const refused =
    Boolean(token) && !SAFE_METHODS.has(request.method) && !isSameOrigin(request);

  return { token: refused ? null : token, refused };
}

export function sessionCookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  };
}

/** Holds `token` in the cookie until the token itself expires. */
export function setSessionCookie(response, cookieName, token, expiresAt) {
  const maxAge = Math.max(0, expiresAt - Math.floor(Date.now() / 1000));
  response.cookies.set(cookieName, token, sessionCookieOptions(maxAge));
  return response;
}

export function clearSessionCookie(response, cookieName) {
  response.cookies.set(cookieName, "", sessionCookieOptions(0));
  return response;
}

/*
 * One customer cookie per store: an account at one store must never be used at
 * another, and on localhost every store shares a host. The X-Store-Slug header
 * only picks the cookie; routes still check the store inside the token.
 */
export const customerSessionCookie = (slug) =>
  `indocia-customer-session-${String(slug).toLowerCase()}`;

export function customerSessionToken(request) {
  const slug = request.headers.get("x-store-slug") || "";
  const known = /^[\w-]{1,100}$/.test(slug);

  return sessionToken(request, known ? customerSessionCookie(slug) : null);
}

export const BUSINESS_SESSION_COOKIE = "indocia-business-session";

/* What the dashboard stores and sends where its token used to be. */
export const COOKIE_SESSION = "cookie";

/**
 * The dashboard's token. `Bearer cookie` means "use the cookie", so a cookie
 * left behind after signing out is never used by a page that did not ask.
 */
export function businessSessionToken(request) {
  const header = request.headers.get("authorization") || "";

  if (header !== `Bearer ${COOKIE_SESSION}`) {
    return { token: header.startsWith("Bearer ") ? header.slice(7) : null, refused: false };
  }

  const token = readCookie(request, BUSINESS_SESSION_COOKIE);
  const refused =
    Boolean(token) && !SAFE_METHODS.has(request.method) && !isSameOrigin(request);

  return { token: refused ? null : token, refused };
}
