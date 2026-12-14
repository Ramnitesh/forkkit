#!/usr/bin/env node
/**
 * A stand-in for Supabase Auth, for exercising login-gated routes in
 * tests without sending real SMS.
 *
 * Sending and verifying a code answer locally; the code is always 123456.
 * The app's `verifyPhoneAccessToken` then makes this call:
 *
 *   GET {SUPABASE_URL}/auth/v1/user
 *   Authorization: Bearer <accessToken>
 *
 * and reads `{ phone }` off the response. This server answers that call
 * by treating the bearer token itself as a 10-digit phone number, so a
 * single instance can serve every test case:
 *
 *   accessToken "8769886969"  ->  { "phone": "+918769886969" }
 *
 * Any other path 404s, which is enough to make an unstubbed Supabase
 * call fail loudly rather than silently pass.
 *
 * DEV ONLY. Never point a real deployment at this.
 *
 * Usage:  node scripts/testing/supabase-stub.mjs [port]
 */

import { createServer } from "node:http";

const port = Number(process.argv[2] || process.env.STUB_PORT || 3222);

/* The code every "sent" SMS carries. */
const OTP = "123456";

const tenDigits = (value) => String(value || "").replace(/\D/g, "").slice(-10);

const user = (digits) => ({ id: `stub-${digits}`, phone: `+91${digits}`, aud: "authenticated", role: "authenticated" });

function reply(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  });
  res.end(body ? JSON.stringify(body) : "");
}

async function readBody(req) {
  let text = "";
  for await (const chunk of req) text += chunk;
  try {
    return JSON.parse(text || "{}");
  } catch {
    return {};
  }
}

const server = createServer(async (req, res) => {
  const path = (req.url || "").split("?")[0];

  if (req.method === "OPTIONS") return reply(res, 204);

  /* Send a code: nothing leaves this machine. */
  if (path === "/auth/v1/otp") {
    await readBody(req);
    return reply(res, 200, { message_id: "stub" });
  }

  if (path === "/auth/v1/verify") {
    const body = await readBody(req);
    const digits = tenDigits(body.phone);
    if (body.token !== OTP || digits.length !== 10) {
      return reply(res, 403, { error_code: "otp_expired", msg: "Token has expired or is invalid" });
    }
    return reply(res, 200, {
      access_token: digits,
      refresh_token: `refresh-${digits}`,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: user(digits),
    });
  }

  if (path === "/auth/v1/logout") return reply(res, 204);

  if (path === "/auth/v1/user") {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    const digits = token.replace(/\D/g, "");

    /* Mirrors Supabase for a bad token: 401, no phone claim. */
    if (digits.length !== 10) return reply(res, 401, { message: "invalid token" });
    return reply(res, 200, user(digits));
  }

  console.log(`[stub] no route for ${req.method} ${path}`);
  return reply(res, 404, { message: `stub: no route for ${path}` });
});

server.listen(port, () => {
  console.log(`[stub] supabase auth stub on http://localhost:${port}`);
});
