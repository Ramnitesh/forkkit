# Plan: move sign-in tokens out of `localStorage`

Status: stages 0 to 3 done; stage 4 proposed. Pending-work item 10.

## Problem

Any script that runs in a page can read `localStorage`, copy the token and use it
elsewhere. Two kinds of secret are there today:

| Secret | Key | Lifetime | What it gives |
| --- | --- | --- | --- |
| Business token | `indocia-token` | 7 days | The store dashboard |
| Partner token | `indocia-partner-token` | 7 days | The partner portal |
| Customer token | `indocia-customer-token-<slug>` | 7 days | One customer at one store, wallet included |
| Phone-verification (Supabase) session | `jalkhata-auth` | Refreshes itself | **A new business or partner sign-in, with no PIN** |

The last row is the most serious. `lib/core/supabase.js` keeps the OTP session, nothing
signs it out, and `/api/business/login` and `/api/partner/login` accept its access
token in place of the PIN. Moving only our own tokens would leave this open.

Platform admin already works the intended way: an HttpOnly cookie and a
non-persistent OTP session.

## Target

One HttpOnly cookie per audience, holding the same JWT as today:

| Audience | Cookie |
| --- | --- |
| Business | `indocia-business-session` |
| Partner | `indocia-partner-session` |
| Customer | `indocia-customer-session-<slug>` |

- `Secure` in production, `SameSite=Lax`, `Path=/`, no `Domain`, so a cookie stays
  on the host that set it. Max age 7 days, as now.
- The browser keeps only the profile (name, role) as its "signed in" marker.
- Audiences stay separate: each helper reads only its own cookie.
- The storefront names its store in an `X-Store-Slug` header, which only picks the
  cookie. The route still checks the store inside the token. This matters on
  `localhost`, where several stores share one host.

## Cross-site requests (required with cookies)

The browser attaches cookies by itself, so another page could try to act for a
signed-in user. `SameSite=Lax` is not enough here: `<store>.indocia.in` and
`indocia.in` count as the same site.

So a `POST`, `PUT`, `PATCH` or `DELETE` that authenticates by cookie is refused
with 403 unless the browser says it came from the same origin
(`Sec-Fetch-Site: same-origin`, or for older browsers an `Origin` matching
`Host`). Check in each stage that no `GET` route changes data.

## Stages

Each stage ships on its own and can be reverted on its own.

### 0. Stop keeping the OTP session (done)

- `persistSession: false` in `lib/core/supabase.js`, as `lib/platform/platform-supabase.js` does.
- Remove the stored `jalkhata-auth` entry when the app loads.
- Check OTP sign-in and signup for business and partner.

No server change and nobody is signed out. A copy already taken stays valid until
it is revoked in Supabase.

### 1. Partner (smallest, proves the pattern) (done)

1. Server: sign-in sets the cookie and still returns the token. The helper reads
   the `Authorization` header if there is one, else the cookie. Add the origin
   check, and `/api/partner/session`: `POST` swaps a stored token for the cookie,
   `DELETE` signs out. The shared code is `lib/auth/session-cookies.mjs`.
2. Browser: on load, swap any stored token and delete it. Stop sending the header
   (`components/partner/partnerApi.js`). Sign-out calls the new route.

The swap keeps the token's original expiry, so nobody has to sign in again.

### 2. Customer (done)

Same steps. In the browser a session's `token` is now the marker
`cookie:<customer id>`, and `customerAuthHeaders()` builds the headers. Covers the public routes that read a customer token when there is
one: checkout, booking, membership and payment proof.

### 3. Business (done)

About 80 browser files build the header from `indocia-token`, so they were left
alone: that key now holds the word `cookie`, and `Authorization: Bearer cookie`
tells the server to use the cookie. The cookie is used only when a page asks, so
one left behind after sign-out does nothing. A stored token is moved when the
dashboard loads, and phone signup sets the cookie too.

### 4. Close the old way

At least 7 days after stage 3, once no old token can still be valid: helpers stop
accepting tokens in the header (`Bearer cookie` stays), sign-in responses stop
returning the token, and the swap routes are removed.

## Tests for each stage

- Cookie flags, and that one audience's cookie is refused by another's routes.
- A write with a foreign or missing `Origin` is refused.
- The swap route refuses an expired or other-audience token.
- Sign-out clears the cookie.
- By hand: sign in, reload, sign out; for business also a POS sale and a print.

## Not solved by this

- A malicious script can still act **while the page is open**. Cookies stop it
  taking the session away.
- Sign-out clears the browser but does not revoke a copied token. Server-side
  revocation, as platform sessions have, is a separate change.
- Signup keeps a PIN hash inside a token in `sessionStorage` until the account is
  created. A four-digit PIN is easy to recover from its hash.

## Approvals needed

These change accepted requests or responses (`app/api/CLAUDE.md`):

- cookies accepted, and writes without a matching `Origin` refused (stages 1 to 3)
- new sign-out and swap routes (stages 1 to 3)
- the header and the returned token removed (stage 4)

Stage 4 would break any client outside this web app that calls these APIs with a
token. None was found in the repository; confirm that none exists elsewhere.
