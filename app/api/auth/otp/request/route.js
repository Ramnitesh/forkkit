import { NextResponse } from "next/server";
import { requestLoginOtp } from "@/lib/phone-auth";

export async function POST(request) {
  try {
    const { phone } = await request.json();
    await requestLoginOtp(phone);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || "Unable to send OTP" },
      { status: 400 },
    );
  }
}
