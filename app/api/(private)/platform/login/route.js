import { getDb } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { PLATFORM_TOKEN_AUDIENCE, signToken, verifyToken } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { findPlatformAdminLoginUserByPhone } from "@/lib/platform-login.mjs";
import { createPlatformSessionRecord } from "@/lib/platform-session.mjs";
import {
  getPlatformSessionCookieOptions,
  PLATFORM_SESSION_COOKIE,
  PLATFORM_SESSION_MAX_AGE_SECONDS,
} from "@/lib/platform-session.mjs";
import { consumeDistributedFixedWindow, getRequestIp } from "@/lib/rate-limit.mjs";

import { err, json, parseJsonRequest, phoneRequestSchema } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { z } from "zod";

const requestSchema = phoneRequestSchema({
  accessToken: z.string().min(1).max(4096),
});

export async function POST(request) {
  const parsed = await parseJsonRequest(request, requestSchema);
  if (parsed.error) return parsed.error;
  const body = parsed.data;

  const phone = normalizePhone(body?.phone);

  if (!phone || !body?.accessToken) {
    return err("A valid phone number and verified OTP are required", 400);
  }

  const db = getDb();

  let loginLimit;
  try {
    loginLimit = await consumeDistributedFixedWindow({
      db,
      key: `platform-login:${getRequestIp(request)}:${phone}`,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
  } catch (error) {
    console.error("Platform login rate limit unavailable:", error);
    return NextResponse.json(
      { error: "Sign-in service temporarily unavailable." },
      { status: 503 },
    );
  }

  if (!loginLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(loginLimit.retryAfterSeconds) },
      },
    );
  }

  try {
    await verifyPhoneAccessToken(body.accessToken, phone);
  } catch (verificationError) {
    return err(
      verificationError.message || "Phone verification failed",
      401,
    );
  }

  const user = await findPlatformAdminLoginUserByPhone(db, phone);

  if (!user) {
    return err("Invalid platform administrator credentials", 401);
  }

  const token = signToken(
    {
      jti: crypto.randomUUID(),
      aud: PLATFORM_TOKEN_AUDIENCE,
      userId: user.id,
      tenantId: null,
      role: "admin",
      email: user.email || "",
      name: user.name || "",
      phone: user.phone || phone,
      platformPermissions: user.platformPermissions ?? null,
    },
    PLATFORM_SESSION_MAX_AGE_SECONDS,
  );

  const payload = verifyToken(token);
  try {
    await createPlatformSessionRecord(db, payload, payload.exp);
  } catch (error) {
    console.error("Platform session record creation failed:", error);
    return err(
      "Platform session storage is unavailable. Try again after deployment setup.",
      503,
      "platform_session_unavailable",
    );
  }

  const response = json({
    user: {
      id: user.id,
      name: user.name || "",
      email: user.email || "",
      phone: user.phone || phone,
      role: "admin",
      tenantId: null,
      platformPermissions: user.platformPermissions ?? null,
    },
    redirect: "/platform",
  });

  response.cookies.set(
    PLATFORM_SESSION_COOKIE,
    token,
    getPlatformSessionCookieOptions(),
  );

  return response;
}
