import { NextResponse } from "next/server";
import { verifyLoginOtp } from "@/lib/phone-auth";

export async function POST(request) {
  try {
    const { phone, code } = await request.json();
    const accessToken = await verifyLoginOtp(phone, code);
    return NextResponse.json({ accessToken });
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || "Invalid OTP" },
      { status: 401 },
    );
  }
}
