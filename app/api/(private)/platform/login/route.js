import { getDb } from "@/lib/core/mongodb";
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { PLATFORM_TOKEN_AUDIENCE, signToken, verifyToken } from "@/lib/auth/auth";
import { normalizePhone } from "@/lib/core/phone";
import { findPlatformAdminLoginUserByPhone } from "@/lib/platform/platform-login.mjs";
import { createPlatformSessionRecord } from "@/lib/platform/platform-session.mjs";
import {
  getPlatformSessionCookieOptions,
  PLATFORM_SESSION_COOKIE,
  PLATFORM_SESSION_MAX_AGE_SECONDS,
} from "@/lib/platform/platform-session.mjs";
import { consumeDistributedFixedWindow, getRequestIp } from "@/lib/core/rate-limit.mjs";

import {
  clearLoginPinFailures,
  isLoginPinLocked,
  recordLoginPinFailure,
} from "@/lib/auth/login-pin";
import { hashPassword, verifyPassword } from "@/lib/auth/password.mjs";
import { platformPinProblem } from "@/lib/platform/platform-pin.mjs";

import { err, json, parseJsonRequest, phoneRequestSchema } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { z } from "zod";

/*
 * Either `pin`, or the OTP `accessToken`. After OTP an admin with no PIN (or one
 * sending `setupPin`) is asked for `newPin` before a session is created.
 */
const requestSchema = phoneRequestSchema({
  accessToken: z.string().min(1).max(4096).optional(),
  pin: z.string().max(16).optional(),
  newPin: z.string().max(16).optional(),
  setupPin: z.boolean().optional(),
});

export async function POST(request) {
  const parsed = await parseJsonRequest(request, requestSchema);
  if (parsed.error) return parsed.error;
  const body = parsed.data;

  const phone = normalizePhone(body?.phone);

  const withOtp = Boolean(body.accessToken);

  if (!phone || (!withOtp && !body.pin)) {
    return err("A valid phone number and a PIN or verified OTP are required", 400);
  }

  if (withOtp && body.newPin) {
    const problem = platformPinProblem(body.newPin);
    if (problem) return err(problem, 400);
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

  if (withOtp) {
    try {
      await verifyPhoneAccessToken(body.accessToken, phone);
    } catch (verificationError) {
      return err(
        verificationError.message || "Phone verification failed",
        401,
      );
    }
  }

  const user = await findPlatformAdminLoginUserByPhone(db, phone);

  if (!withOtp) {
    /* One answer for an unknown number, no PIN and a wrong PIN. */
    const wrong = () => err("Invalid phone number or PIN", 401);

    if (!user?.loginPinHash) return wrong();
    if (isLoginPinLocked(user)) {
      return err("Too many incorrect PIN attempts. Try again in 15 minutes.", 429);
    }
    if (!verifyPassword(body.pin, user.loginPinHash)) {
      await recordLoginPinFailure(db, "users", user.id);
      return wrong();
    }
    await clearLoginPinFailures(db, "users", user.id);
  }

  if (!user) {
    return err("Invalid platform administrator credentials", 401);
  }

  if (withOtp && !body.newPin && (body.setupPin || !user.loginPinHash)) {
    return json({ requiresPinSetup: true });
  }

  if (withOtp && body.newPin) {
    await db.query(`UPDATE users SET "loginPinHash" = $1 WHERE id = $2`, [
      hashPassword(body.newPin),
      user.id,
    ]);
    await clearLoginPinFailures(db, "users", user.id);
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
