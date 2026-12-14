import { requestPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { getDb } from "@/lib/core/mongodb";
import { normalizePhone } from "@/lib/core/phone";
import { supabase, toE164 } from "@/lib/core/supabase";
import { logAuthEvent, AUTH_EVENT_TYPES } from "@/lib/business/customer-activity";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { publicLimitResponse } from "@/api/_lib/public-limit";
import { logTrafficEvent } from "@/lib/platform/platform-analytics";
import { clientIpFromRequest } from "@/lib/core/geo";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";

/**
 * POST /api/customer/auth/otp/request
 *
 * Sends a Supabase phone OTP for storefront customer login. Unlike the
 * business signup OTP, customers are auto-created on verify, so this
 * endpoint never rejects unknown numbers.
 *
 * Body: { phone: "E.164", tenantSlug: "store-slug" }
 */
export async function POST(request) {
  try {
    const body = await request.json();
    const invalid = refuseBody(publicBodies.customerOtpRequest, body);
    if (invalid) return invalid;
    const { phone, tenantSlug } = body;

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return err("Please enter a valid mobile number", 400);
    }

    if (!tenantSlug) {
      return err("tenantSlug is required", 400);
    }

    const limited = await publicLimitResponse(request, "otp-request", { subject: cleanPhone });
    if (limited) return limited;

    const db = getDb();

    /*
     * Tenant must exist so we don't send OTPs for bogus stores.
     */
    const { rows: tenantRows } = await db.query(
      `
        SELECT id
        FROM tenants
        WHERE slug = $1
        LIMIT 1
      `,
      [tenantSlug],
    );

    if (!tenantRows.length) {
      return err("Store not found", 404);
    }

    await requestPhoneOtp({
      supabase,
      phone: toE164(cleanPhone),
      product: "indocia",
    });

    /* "Tried to login": recorded once the OTP was actually sent, so the
       Activity page shows attempts even when the visitor never verifies. */
    await logAuthEvent({
      tenantId: tenantRows[0].id,
      eventType: AUTH_EVENT_TYPES.otp_requested,
      phone: cleanPhone,
      request,
    });

    return json({ success: true });
  } catch (error) {
    return err(error?.message || "Unable to send OTP", 400);
  }
}
