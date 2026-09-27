#!/usr/bin/env node
/**
 * A stand-in for Supabase Auth, for exercising login-gated routes in
 * tests without sending real SMS.
 *
 * The app's `verifyPhoneAccessToken` makes exactly one call:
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
 * Usage:  node scripts/supabase-stub.mjs [port]
 */

import { createServer } from "node:http";

const port = Number(process.argv[2] || process.env.STUB_PORT || 3222);

const server = createServer((req, res) => {
  const path = (req.url || "").split("?")[0];

  if (path !== "/auth/v1/user") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: `stub: no route for ${path}` }));
    return;
  }

  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const digits = token.replace(/\D/g, "");

  if (digits.length !== 10) {
    // Mirrors Supabase's behaviour for a bad token: 401, no phone claim.
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "invalid token" }));
    return;
  }

  console.log(`[stub] verified +${digits}`);

  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ id: `stub-${digits}`, phone: `+91${digits}` }));
});

server.listen(port, () => {
  console.log(`[stub] supabase auth stub on http://localhost:${port}`);
});
