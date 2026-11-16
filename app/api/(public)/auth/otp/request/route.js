import { NextResponse } from "next/server";
import { requestPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { getDb, ensureSchema } from "@/lib/mongodb";
import { supabase, toE164 } from "@/lib/supabase";
import { normalizePhone, phoneLookupValues } from "@/lib/phone";

/**
 * POST /api/auth/otp/request
 *
 * Sends a phone OTP. The `users` table is only consulted for the two
 * merchant flows:
 *
 *   requireUserExists: true   → store login, the number must exist
 *   requireUserExists: false  → store signup, the number must be new
 *
 * `forPartner: true` opts out of that check entirely. Partner accounts
 * live in their own table (`partner_accounts`), so the SAME phone may
 * legitimately own a store AND a partner login. A tenant owner joining
 * the partner portal must not be rejected because their number is
 * already a `users` row.
 */
export async function POST(request) {
  try {
    const {
      phone,
      requireUserExists = true,
      forPartner = false,
    } = await request.json();
    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return NextResponse.json(
        { error: "Please enter a valid mobile number" },
        { status: 400 },
      );
    }

    if (!forPartner) {
      await ensureSchema();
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

      if (requireUserExists && !rows.length) {
        return NextResponse.json(
          { error: "This number is not registered. Please sign up." },
          { status: 400 },
        );
      }

      if (!requireUserExists && rows.length) {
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
    return NextResponse.json(
      { error: error?.message || "Unable to send OTP" },
      { status: 400 },
    );
  }
}
