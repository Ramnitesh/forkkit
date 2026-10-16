import { v4 as uuid } from "uuid";

import { verifyLoginOtp } from "@/lib/phone-auth";
import { normalizePhone } from "@/lib/phone";
import { getDb, ensureSchema } from "@/lib/mongodb";
import { bindReferral } from "@/lib/referrals";
import { logAuthEvent, AUTH_EVENT_TYPES } from "@/lib/customer-activity";
import { normalizeAddresses } from "@/lib/addresses";

import { json, err } from "@/api/_lib/helpers";
import { signCustomerToken } from "@/api/_lib/customer-auth";

/**
 * POST /api/customer/auth/otp/verify
 *
 * Verifies the Supabase phone OTP and returns an Indocia customer JWT
 * plus the profile. The customer row is auto-created on first login —
 * storefront login never requires a separate signup step.
 *
 * Body: { phone: "10-digit", code: "123456", tenantSlug: "store-slug", referralCode? }
 */
export async function POST(request) {
  try {
    const { phone, code, tenantSlug, referralCode } = await request.json();

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return err("Please enter a valid 10-digit mobile number", 400);
    }

    if (!code || !tenantSlug) {
      return err("OTP code and tenantSlug are required", 400);
    }

    await ensureSchema();

    const db = getDb();

    const { rows: tenantRows } = await db.query(
      `
        SELECT id, slug, name, logo
        FROM tenants
        WHERE slug = $1
        LIMIT 1
      `,
      [tenantSlug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("Store not found", 404);
    }

    /*
     * Throws on invalid/expired OTP (handled by the shared helper).
     *
     * A thrown verification is the interesting failure — the visitor held
     * a real session and got the code wrong or let it expire — so it is
     * recorded as a failed login before the error propagates.
     */
    try {
      await verifyLoginOtp(cleanPhone, code);
    } catch (otpError) {
      await logAuthEvent({
        tenantId: tenant.id,
        eventType: AUTH_EVENT_TYPES.login_failed,
        phone: cleanPhone,
        reason: otpError?.message || "Invalid OTP",
        request,
      });

      throw otpError;
    }

    /*
     * Find or create the customer for this tenant + phone.
     */
    let customer;

    /* Referral outcome for an account's first login, echoed to the storefront
       so it can confirm "your ₹X is in your wallet". Null when no code was
       supplied, or when the account already has a referral. */
    let referral = null;

    const { rows: existingRows } = await db.query(
      `
        SELECT id, "tenantId", phone, name, email, "walletBalance",
               points, "membershipTierId", addresses
        FROM customers
        WHERE "tenantId" = $1 AND phone = $2
        LIMIT 1
      `,
      [tenant.id, cleanPhone],
    );

    if (existingRows.length) {
      customer = existingRows[0];
    } else {
      const customerId = uuid();

      const { rows: insertedRows } = await db.query(
        `
          INSERT INTO customers (
            id,
            "tenantId",
            phone,
            "createdAt"
          )
          VALUES ($1, $2, $3, $4)
          RETURNING id, "tenantId", phone, name, email, "walletBalance",
                    points, "membershipTierId", addresses
        `,
        [customerId, tenant.id, cleanPhone, new Date().toISOString()],
      );

      customer = insertedRows[0];
    }

    /*
     * REFERRAL REWARDS — bind on the first login of an account that has no
     * referral yet.
     *
     * This deliberately runs for an EXISTING customer row too, not only one
     * this request created. A referred friend usually does not sign up before
     * ordering: they tap the link, browse, and check out as a guest, and
     * guest checkout calls ensureCustomerRecord, which creates the customers
     * row first. Binding only on row creation therefore dropped the code for
     * the most likely journey there is — silently, with nothing shown to
     * either party. If they ever logged in afterwards the code was still in
     * localStorage and was refused for the same reason.
     *
     * Farming is not weakened by this. bindReferral owns the real guard: it
     * refuses any customer that already has a referral row, and
     * customer_referrals is unique on ("tenantId","referredCustomerId"), so an
     * account can be attributed exactly once, ever. The old check here was a
     * stricter approximation of that same invariant, in the wrong layer.
     *
     * The code is resolved from the database inside bindReferral, so nothing
     * about who is being credited is trusted from the client. A rejected code
     * (self-referral, same phone, already referred) must not block login, so
     * the result is only reported back.
     */
    if (referralCode) {
      const bound = await bindReferral({
        tenantId: tenant.id,
        code: referralCode,
        referredCustomerId: customer.id,
      });

      referral = bound.ok
        ? {
            applied: true,
            /* The bonus is already in their wallet, so the storefront can say
               so immediately rather than promising it later. Zero means the
               tenant runs a referrer-only program. */
            bonusAmount: bound.bonus?.credited ? bound.bonus.amount : 0,
          }
        : { applied: false, reason: bound.code, message: bound.error };
    }

    const token = signCustomerToken(customer, tenant);

    /*
     * Successful login: record it for the Activity page and stamp the
     * customer's own last-login / last-seen. lastSeenAt is also touched by
     * orders, so lastLoginAt is the field that only ever means a login.
     */
    const now = new Date().toISOString();

    await logAuthEvent({
      tenantId: tenant.id,
      eventType: AUTH_EVENT_TYPES.login_success,
      customerId: customer.id,
      phone: cleanPhone,
      request,
    });

    await db.query(
      `
        UPDATE customers
        SET "lastSeenAt" = $2, "lastLoginAt" = $2
        WHERE id = $1
      `,
      [customer.id, now],
    );

    return json({
      accessToken: token,
      ...(referral ? { referral } : {}),
      customer: {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        email: customer.email,
        walletBalance: Number(customer.walletBalance || 0),
        points: Number(customer.points || 0),
        membershipTierId: customer.membershipTierId || null,
        addresses: normalizeAddresses(customer.addresses),
      },
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        logo: tenant.logo,
      },
    });
  } catch (error) {
    return err(error?.message || "Invalid OTP", 401);
  }
}
