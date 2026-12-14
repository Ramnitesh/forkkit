# Security Recommendations

## P0

1. JWT production fallback removal and startup validation are implemented;
   extend fail-fast configuration checks to database/payment/push secrets.
2. Signup transaction calls now use dedicated PostgreSQL clients; add
   disposable-database integration coverage.
3. Wildcard CORS and permissive framing are removed; maintain an explicit
   production `CORS_ORIGINS` allowlist and approve any future embedding origin
   separately.
4. Define tenant isolation test coverage and run cross-tenant probes.

## P1

1. The platform-admin JWT now uses an eight-hour HttpOnly, same-site cookie;
   migrate the remaining business, customer, and partner browser sessions to
   protected cookies or an equivalent short-lived token model.
2. Add distributed rate limits to login, OTP, signup, checkout, and public
   mutations. Platform OTP/login now have PostgreSQL fixed-window limits with a
   process-local fallback; monitor database availability and table adoption.
3. Centralize request validation and response sanitization.
4. Validate and cap uploaded files and enforce server-side media transformations.
5. Add request IDs and structured security event logging.
6. Add dependency vulnerability and secret scanning to CI.
7. Keep the dedicated OTP platform-admin login and separate platform/business
   JWT audiences and server-side action-to-section permission checks. Add
   endpoint/browser integration coverage, deploy the platform-session migration,
   verify server-side revocation,
   and review whether empty platform permission arrays should retain legacy
   full access. A frontend role check must never be the only security boundary.

## P2

1. Add refresh-token rotation and server logout invalidation.
2. Add a maintained password-hash migration and upgrade path.
3. Establish row-level tenant isolation defense after migration approval.
