/**
 * The storefront's client-side session store.
 *
 * Phone number is the customer identity - `customers` has a unique index on
 * ("tenantId", phone) - and this module is the single owner of where that
 * identity is kept between page loads. Everything else in the storefront
 * reads and writes it through here.
 *
 * The key names are the whole contract between the login screen, the cart, the
 * booking flow and every other tenant surface. They are per-tenant because one
 * browser can hold accounts for several stores, and an account at one store
 * must never be presented as an account at another.
 *
 * The token itself is in an HttpOnly cookie. A session's `token` here is only a
 * marker (`cookie:<customer id>`) that says "signed in" and changes with the
 * account. Sessions from before the cookie still hold a real token until
 * `moveStoredCustomerToken` moves it.
 *
 * Nothing here is trusted by the server, so every consumer has to survive a
 * stale or hand-edited value.
 */

export const tokenKey = (slug) => `indocia-customer-token-${slug}`;

export const customerKey = (slug) => `indocia-customer-${slug}`;

const COOKIE_SESSION = "cookie:";

export const cookieSession = (customer) => `${COOKIE_SESSION}${customer?.id || ""}`;

const isCookieSession = (token) => token.startsWith(COOKIE_SESSION);

/** The headers that sign a storefront request in; none for a guest. */
export function customerAuthHeaders(slug, token) {
  if (!token) return {};

  return {
    "X-Store-Slug": slug,
    ...(isCookieSession(token) ? {} : { Authorization: `Bearer ${token}` }),
  };
}

/**
 * Move a token stored before the cookie existed. Resolves true if the server no
 * longer accepts it, in which case the session has been cleared.
 */
export async function moveStoredCustomerToken(slug) {
  if (typeof window === "undefined" || !slug) return false;

  try {
    const token = localStorage.getItem(tokenKey(slug));
    if (!token) return false;

    const response = await fetch("/api/customer/session", {
      method: "POST",
      headers: customerAuthHeaders(slug, token),
    });

    if (response.ok) localStorage.removeItem(tokenKey(slug));
    if (response.status !== 401) return false;

    clearCustomerSession(slug);
    return true;
  } catch {
    /* Offline: the stored token keeps working and is moved next time. */
    return false;
  }
}

/*
 * A coupon code captured from a shared `?ref=` link, waiting to be claimed at
 * signup. Per-tenant for the same reason the token is: a code from one store
 * must never be spent at another.
 */
export const pendingRefKey = (slug) => `indocia-coupon-${slug}`;

/*
 * The key this used before the referral → coupon rename. Read as a fallback and
 * cleared alongside the new key so a code captured before an upgrade is not
 * stranded in the browser.
 */
export const legacyPendingRefKey = (slug) => `indocia-referral-${slug}`;

/*
 * The last completed order or booking, so the account page can show the
 * success state on top of the customer's order history. Per-tenant for the
 * same reason.
 */
export const orderSuccessKey = (slug) => `indocia-order-success-${slug}`;

/* =========================================================
   SESSION
   ========================================================= */

/**
 * The verified session held for a store, or null.
 *
 * The profile is what says someone is signed in; the token is in the cookie.
 */
export function getStoredCustomer(slug) {
  if (typeof window === "undefined" || !slug) return null;

  try {
    const stored = localStorage.getItem(customerKey(slug));

    if (!stored) return null;

    const customer = JSON.parse(stored);

    return {
      token: localStorage.getItem(tokenKey(slug)) || cookieSession(customer),
      customer,
    };
  } catch {
    return null;
  }
}

/**
 * Persist a verified customer session for this store.
 *
 * Exported so the cart and booking flows can adopt the session they get back
 * from an OTP verification without a second login.
 */
export function storeCustomerSession(slug, { accessToken, customer }) {
  if (typeof window === "undefined" || !slug || !accessToken) return null;

  const session = { token: accessToken, customer };

  try {
    if (isCookieSession(accessToken)) localStorage.removeItem(tokenKey(slug));
    else localStorage.setItem(tokenKey(slug), accessToken);
    localStorage.setItem(customerKey(slug), JSON.stringify(customer));

    return session;
  } catch {
    return null;
  }
}

/**
 * Drop the session for one store, leaving every other store's alone.
 */
export function clearCustomerSession(slug) {
  if (typeof window === "undefined" || !slug) return;

  try {
    localStorage.removeItem(tokenKey(slug));
    localStorage.removeItem(customerKey(slug));
  } catch {
    /* storage disabled - the in-memory session is dropped by the caller */
  }

  /* If this fails the cookie is left behind unused: nothing is sent for a
     store with no session. */
  fetch("/api/customer/session", {
    method: "DELETE",
    headers: { "X-Store-Slug": slug },
    keepalive: true,
  }).catch(() => {});
}

/* =========================================================
   COUPON CODE
   ========================================================= */

/**
 * Capture a coupon code from the current URL, if there is one.
 *
 * Runs from the tenant layout on every page load, so the code is already saved
 * by the time the customer reaches the login screen or the checkout.
 */
export function captureCouponCode(slug) {
  if (typeof window === "undefined" || !slug) return null;

  try {
    const code = new URLSearchParams(window.location.search).get("ref");

    if (!code) return null;

    const clean = code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 32);

    if (!clean) return null;

    localStorage.setItem(pendingRefKey(slug), clean);

    return clean;
  } catch {
    return null;
  }
}

export function readPendingCouponCode(slug) {
  if (typeof window === "undefined" || !slug) return null;

  try {
    return (
      localStorage.getItem(pendingRefKey(slug)) ||
      localStorage.getItem(legacyPendingRefKey(slug))
    );
  } catch {
    return null;
  }
}

export function clearPendingCouponCode(slug) {
  if (typeof window === "undefined" || !slug) return;

  try {
    localStorage.removeItem(pendingRefKey(slug));
    localStorage.removeItem(legacyPendingRefKey(slug));
  } catch {
    /* ignore */
  }
}

/* =========================================================
   LAST ORDER / BOOKING
   ========================================================= */

/**
 * The order or booking most recently completed at this store, if it has not
 * been dismissed yet.
 *
 * Written by the checkout and booking flows, read once by the account page to
 * show the success banner on top of the order history. `kind` discriminates
 * the two shapes the banner renders.
 */
export function readStoredOrderSuccess(slug) {
  if (typeof window === "undefined" || !slug) return null;

  try {
    const saved = localStorage.getItem(orderSuccessKey(slug));

    if (!saved) return null;

    const parsed = JSON.parse(saved);

    if (!parsed || typeof parsed !== "object") {
      clearStoredOrderSuccess(slug);

      return null;
    }

    return parsed;
  } catch {
    /*
     * Unparseable - most often a half-written value from a tab that was closed
     * mid-write. Left in place it would fail to parse on every later read, so
     * it is dropped rather than retried.
     */
    clearStoredOrderSuccess(slug);

    return null;
  }
}

export function writeStoredOrderSuccess(slug, payload) {
  if (typeof window === "undefined" || !slug || !payload) return null;

  try {
    localStorage.setItem(orderSuccessKey(slug), JSON.stringify(payload));

    return payload;
  } catch {
    return null;
  }
}

/**
 * Dismiss the success banner. The order itself is on the server; this only
 * forgets that it has not been acknowledged yet.
 */
export function clearStoredOrderSuccess(slug) {
  if (typeof window === "undefined" || !slug) return;

  try {
    localStorage.removeItem(orderSuccessKey(slug));
  } catch {
    /* ignore */
  }
}
