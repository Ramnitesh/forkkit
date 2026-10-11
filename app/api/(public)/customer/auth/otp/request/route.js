import { requestPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { getDb, ensureSchema } from "@/lib/mongodb";
import { normalizePhone } from "@/lib/phone";
import { supabase, toE164 } from "@/lib/supabase";
import { logAuthEvent, AUTH_EVENT_TYPES } from "@/lib/customer-activity";

import { json, err } from "@/api/_lib/helpers";
import { logTrafficEvent } from "@/lib/platform-analytics";
import { clientIpFromRequest } from "@/lib/geo";

/**
 * POST /api/customer/auth/otp/request
 *
 * Sends a Supabase phone OTP for storefront customer login. Unlike the
 * business signup OTP, customers are auto-created on verify, so this
 * endpoint never rejects unknown numbers.
 *
 * Body: { phone: "10-digit", tenantSlug: "store-slug" }
 */
export async function POST(request) {
  try {
    const { phone, tenantSlug } = await request.json();

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return err("Please enter a valid 10-digit mobile number", 400);
    }

    if (!tenantSlug) {
      return err("tenantSlug is required", 400);
    }

    await ensureSchema();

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
