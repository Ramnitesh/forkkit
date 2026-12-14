import { NextResponse } from "next/server";
import { requestPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { getDb } from "@/lib/core/mongodb";
import { supabase, toE164 } from "@/lib/core/supabase";
import { normalizePhone } from "@/lib/core/phone";
import { findActivePlatformAdminByPhone } from "@/lib/platform/platform-login.mjs";
import { consumeDistributedFixedWindow, getRequestIp } from "@/lib/core/rate-limit.mjs";
import { parseJsonRequest, phoneRequestSchema } from "@/api/_lib/helpers";

const requestSchema = phoneRequestSchema();

export async function POST(request) {
  const parsed = await parseJsonRequest(request, requestSchema);
  if (parsed.error) return parsed.error;
  const body = parsed.data;

  const phone = normalizePhone(body?.phone);

  if (!phone) {
    return NextResponse.json(
      { error: "Please enter a valid mobile number" },
      { status: 400 },
    );
  }

  const db = getDb();

  let otpLimit;
  let ipLimit;

  try {
    otpLimit = await consumeDistributedFixedWindow({
      db,
      key: `platform-otp-request:${phone}`,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });

    if (!otpLimit.allowed) {
      return NextResponse.json(
        { error: "Too many verification requests. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(otpLimit.retryAfterSeconds) },
        },
      );
    }

    ipLimit = await consumeDistributedFixedWindow({
      db,
      key: `platform-otp-request-ip:${getRequestIp(request)}`,
      limit: 20,
      windowMs: 10 * 60 * 1000,
    });

    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many verification requests. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
        },
      );
    }
  } catch (error) {
    console.error("Platform OTP rate limit unavailable:", error);
    return NextResponse.json(
      { error: "Verification service temporarily unavailable." },
      { status: 503 },
    );
  }

  try {
    const admin = await findActivePlatformAdminByPhone(db, phone);

    if (!admin) {
      return NextResponse.json({ success: true });
    }

    await requestPhoneOtp({
      supabase,
      phone: toE164(phone),
      product: "indocia",
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Platform OTP request failed:", error);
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
