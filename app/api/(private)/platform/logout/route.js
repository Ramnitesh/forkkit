import { NextResponse } from "next/server";

import {
  getPlatformSessionCookieOptions,
  getPlatformSessionToken,
  PLATFORM_SESSION_COOKIE,
  revokePlatformSession,
} from "@/lib/platform/platform-session.mjs";
import { verifyToken } from "@/lib/auth/auth";
import { getDb } from "@/lib/core/mongodb";

export async function POST(request) {
  const token = getPlatformSessionToken(request);
  const payload = verifyToken(token);

  if (payload?.jti) {
    try {
      await revokePlatformSession(getDb(), payload);
    } catch (error) {
      console.error("Platform session revocation failed:", error);
    }
  }

  const response = NextResponse.json({ success: true });

  response.cookies.set(PLATFORM_SESSION_COOKIE, "", {
    ...getPlatformSessionCookieOptions(),
    maxAge: 0,
  });

  return response;
}
