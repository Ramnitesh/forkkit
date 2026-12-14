import { NextResponse } from "next/server";
import { requestPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { getDb } from "@/lib/core/mongodb";
import { supabase, toE164 } from "@/lib/core/supabase";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";
import { publicLimitResponse } from "@/api/_lib/public-limit";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";
import { refuseBody } from "@/api/_lib/helpers";

/**
 * POST /api/auth/otp/request
 *
 * Sends a phone OTP. The `users` table is consulted for account sign-in and
 * signup flows:
 *
 *   requireUserExists: true   → account sign-in
 *   requireUserExists: false  → signup; the number must be new unless the
 *                                shared flow explicitly allows existing users
 *
 * Platform sign-in uses its dedicated OTP endpoint.
 * `forPartner: true` opts out of the check entirely. Partner accounts
 * live in their own table (`partner_accounts`), so the SAME phone may
 * legitimately own a store AND a partner login. A tenant owner joining
 * the partner portal must not be rejected because their number is
 * already a `users` row.
 */
export async function POST(request) {
  try {
    const body = await request.json();
    const invalid = refuseBody(publicBodies.loginOtpRequest, body);
    if (invalid) return invalid;
    const {
      phone,
      requireUserExists = true,
      forPartner = false,
      allowExistingUser = false,
    } = body;
    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return NextResponse.json(
        { error: "Please enter a valid mobile number" },
        { status: 400 },
      );
    }

    const limited = await publicLimitResponse(request, "otp-request", { subject: cleanPhone });
    if (limited) return limited;

    if (!forPartner) {
      const db = getDb();

      const { rows } = await db.query(
        `
          SELECT id
          FROM users
          WHERE phone = ANY($1::text[])
          LIMIT 1
        `,
        [phoneLookupValues(phone)],
      );

      if (!requireUserExists && rows.length && !allowExistingUser) {
        return NextResponse.json(
          { error: "This number already exists. Please use another number." },
          { status: 400 },
        );
      }
    }

    await requestPhoneOtp({
      supabase,
      phone: toE164(cleanPhone),
      product: "indocia",
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Phone OTP request failed:", error);
    return NextResponse.json(
      {
        error:
          error?.message ||
          "OTP could not be sent. Please check the mobile number and try again.",
      },
      { status: 400 },
    );
  }
}
