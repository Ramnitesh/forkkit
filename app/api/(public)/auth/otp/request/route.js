import { NextResponse } from "next/server";
import { requestPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { getDb, ensureSchema } from "@/lib/mongodb";
import { supabase, toE164 } from "@/lib/supabase";

export async function POST(request) {
  try {
    const { phone, requireUserExists = true } = await request.json();
    const cleanPhone = String(phone || "").replace(/\D/g, "");

    if (!cleanPhone || cleanPhone.length !== 10) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile number" },
        { status: 400 },
      );
    }

    await ensureSchema();
    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT id
        FROM users
        WHERE phone = $1
        LIMIT 1
      `,
      [cleanPhone],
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
