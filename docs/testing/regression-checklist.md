# Regression Checklist

Before and after structural changes:

- [ ] Existing routes and HTTP response shapes preserved
- [ ] Existing query parameters and request formats preserved
- [ ] UI callers and API request/response contracts reviewed together
- [ ] Database schema, migrations, queries, serializers, and UI mapping verified together
- [ ] Role, permission, tenant, and outlet rules match across UI and API
- [ ] Success, loading, empty, and error states cover API outcomes
- [ ] Business status rules unchanged
- [ ] Financial calculations unchanged
- [ ] Wallet and points movements remain idempotent
- [ ] Coupon and membership rewards remain idempotent
- [ ] Inventory cannot go negative without documented behavior
- [ ] Tenant and outlet isolation preserved
- [ ] Staff permission boundaries preserved
- [ ] Suspended tenant behavior preserved
- [ ] Customer/tenant PWA routes and subdomains preserved
- [ ] External payment/OTP/push/WhatsApp flows tested
- [ ] Platform-admin login remains separate from business signup and business login
- [ ] Business owners and staff cannot access `/platform` or `/api/platform/...`
- [ ] Platform admins cannot be created through tenant/business signup
- [ ] Platform and business sessions are not interchangeable
- [ ] Platform logout and redirect behavior remain isolated
- [ ] Production build and static generation pass
- [ ] No source file exceeds 1,000 lines except documented exceptions
- [ ] Performance baseline is compared without claimed gains
- [ ] Live database verification uses a disposable database and explicit opt-in
- [ ] Migration, seed, OTP, payment, webhook, and E2E live checks are approved
  separately and do not use production credentials
