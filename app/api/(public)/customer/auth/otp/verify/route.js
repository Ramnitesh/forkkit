import { verifyToken } from "@/lib/auth/auth";
import { customerSessionCookie, isSameOrigin, setSessionCookie } from "@/lib/auth/session-cookies.mjs";
import { v4 as uuid } from "uuid";

import { verifyLoginOtp } from "@/lib/auth/phone-auth";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";
import { getDb } from "@/lib/core/mongodb";
import { bindCoupon } from "@/lib/growth/coupons";
import { logAuthEvent, AUTH_EVENT_TYPES } from "@/lib/business/customer-activity";
import { normalizeAddresses } from "@/lib/core/addresses";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { signCustomerToken } from "@/api/_lib/customer-auth";
import { publicLimitResponse } from "@/api/_lib/public-limit";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";

/**
 * POST /api/customer/auth/otp/verify
 *
 * Verifies the Supabase phone OTP and returns an Indocia customer JWT
 * plus the profile. The customer row is auto-created on first login -
 * storefront login never requires a separate signup step.
 *
 * Body: { phone: "E.164", code: "123456", tenantSlug: "store-slug", couponCode? }
 */
export async function POST(request) {
  try {
    const body = await request.json();
    const invalid = refuseBody(publicBodies.customerOtpVerify, body);
    if (invalid) return invalid;
    const { phone, code, tenantSlug, couponCode } = body;

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return err("Please enter a valid mobile number", 400);
    }

    if (!code || !tenantSlug) {
      return err("OTP code and tenantSlug are required", 400);
    }

    const limited = await publicLimitResponse(request, "otp-verify", { subject: cleanPhone });
    if (limited) return limited;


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
     * A thrown verification is the interesting failure - the visitor held
     * a real session and got the code wrong or let it expire - so it is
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

    /* Coupon outcome for an account's first login, echoed to the storefront
       so it can confirm "your ₹X is in your wallet". Null when no code was
       supplied, or when the account already has a coupon. */
    let coupon = null;

    const { rows: existingRows } = await db.query(
      `
        SELECT id, "tenantId", phone, name, email, "walletBalance",
               points, "membershipTierId", addresses
        FROM customers
        WHERE "tenantId" = $1 AND phone = ANY($2::text[])
        LIMIT 1
      `,
      [tenant.id, phoneLookupValues(phone)],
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
     * COUPON REWARDS - bind on the first login of an account that has no
     * coupon yet.
     *
     * This deliberately runs for an EXISTING customer row too, not only one
     * this request created. A friend who redeems usually does not sign up before
     * ordering: they tap the link, browse, and check out as a guest, and
     * guest checkout calls ensureCustomerRecord, which creates the customers
     * row first. Binding only on row creation therefore dropped the code for
     * the most likely journey there is - silently, with nothing shown to
     * either party. If they ever logged in afterwards the code was still in
     * localStorage and was refused for the same reason.
     *
     * Farming is not weakened by this. bindCoupon owns the real guard: it
     * refuses any customer that already has a coupon row, and
     * customer_coupons is unique on ("tenantId","redeemerCustomerId"), so an
     * account can be attributed exactly once, ever. The old check here was a
     * stricter approximation of that same invariant, in the wrong layer.
     *
     * The code is resolved from the database inside bindCoupon, so nothing
     * about who is being credited is trusted from the client. A rejected code
     * (self-coupon, same phone, already redeemer) must not block login, so
     * the result is only reported back.
     */
    if (couponCode) {
      const bound = await bindCoupon({
        tenantId: tenant.id,
        code: couponCode,
        redeemerCustomerId: customer.id,
      });

      coupon = bound.ok
        ? {
            applied: true,
            /* The bonus is already in their wallet, so the storefront can say
               so immediately rather than promising it later. Zero means the
               tenant runs a sharer-only program. */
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

    const response = json({
      accessToken: token,
      ...(coupon ? { coupon } : {}),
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

    /* Not for a sign-in posted by another site, which would plant its account. */
    if (isSameOrigin(request)) {
      setSessionCookie(response, customerSessionCookie(tenant.slug), token, verifyToken(token).exp);
    }

    return response;
  } catch (error) {
    return err(error?.message || "Invalid OTP", 401);
  }
}
