import { NextResponse } from "next/server";
import { verifyLoginOtp } from "@/lib/phone-auth";
import { normalizePhone } from "@/lib/phone";
import { publicLimitResponse } from "@/api/_lib/public-limit";
import { publicBodies } from "@/lib/public-body-schemas.mjs";
import { refuseBody } from "@/api/_lib/helpers";

export async function POST(request) {
  try {
    const body = await request.json();
    const invalid = refuseBody(publicBodies.loginOtpVerify, body);
    if (invalid) return invalid;
    const { phone, code } = body;
    const limited = await publicLimitResponse(request, "otp-verify", {
      subject: normalizePhone(phone),
    });
    if (limited) return limited;
    const accessToken = await verifyLoginOtp(phone, code);
    return NextResponse.json({ accessToken });
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || "Invalid OTP" },
      { status: 401 },
    );
  }
}
