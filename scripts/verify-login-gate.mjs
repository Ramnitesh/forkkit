#!/usr/bin/env node
/**
 * Regression harness for the login role gate.
 *
 * The bug: STAFF_LOGIN_ROLES = [owner, manager, staff, super_admin] did
 * not include "admin", and the login route tested that list *before*
 * its platform-admin branch. Every platform admin therefore got
 * 401 "Invalid credentials" and the /platform branch was unreachable.
 *
 * Real OTP is not available here, so this exercises the app against
 * scripts/supabase-stub.mjs, which treats the bearer token as the
 * phone number. The genuine route handler runs end to end - the only
 * thing faked is the SMS provider.
 *
 * Usage:
 *   node scripts/supabase-stub.mjs 3222 &
 *   SUPABASE_URL=http://localhost:3222 npx next start -p 3111 &
 *   node --env-file=.env scripts/verify-login-gate.mjs
 */

const BASE = process.env.VERIFY_BASE_URL || "http://localhost:3111";

const { canLogin, isPlatformAdmin, STAFF_LOGIN_ROLES } = await import(
  "../lib/permissions.js"
);

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

let pass = 0;
let fail = 0;

function check(name, ok, detail = "") {
  if (ok) pass++;
  else fail++;

  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
}

async function login(phone) {
  const res = await fetch(`${BASE}/api/business/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    /* The stub reads the phone out of the bearer token. */
    body: JSON.stringify({ phone, accessToken: phone }),
  });

  return { status: res.status, body: await res.json().catch(() => null) };
}

async function main() {
  console.log(`\n--- Login role gate verification against ${BASE} ---\n`);

  /* ---------- Unit: the predicate itself ---------- */

  check(
    '"admin" is not a business staff role',
    !STAFF_LOGIN_ROLES.includes("admin"),
    STAFF_LOGIN_ROLES.join(","),
  );

  check(
    "platform admin is recognised (role admin, no tenant)",
    isPlatformAdmin({ role: "admin", tenantId: null }) === true,
  );

  check(
    "admin WITH a tenantId is not a platform admin",
    isPlatformAdmin({ role: "admin", tenantId: "t-1" }) === false,
  );

  check(
    "business owner may log in",
    canLogin({ role: "owner", tenantId: "t-1" }) === true,
  );

  check(
    "deactivated user is refused",
    canLogin({ role: "owner", tenantId: "t-1", isActive: false }) === false,
  );

  check(
    "unknown role is refused",
    canLogin({ role: "customer", tenantId: "t-1" }) === false,
  );

  check("null user is refused", canLogin(null) === false);

  /* ---------- Integration: the real route, real DB rows ---------- */

  const { rows: adminRows } = await pool.query(
    `SELECT phone, role, "tenantId" FROM users WHERE role = 'admin' AND "tenantId" IS NULL LIMIT 1`,
  );

  const adminLogin = await login(adminRows[0].phone);

  check(
    "platform admin gets a token (was 401 Invalid credentials)",
    adminLogin.status === 200 && Boolean(adminLogin.body?.token),
    `status=${adminLogin.status} ${JSON.stringify(adminLogin.body).slice(0, 120)}`,
  );

  check(
    "platform admin is routed to /platform",
    adminLogin.body?.redirect === "/platform",
    `redirect=${adminLogin.body?.redirect}`,
  );

  check(
    "platform admin gets no tenant attached",
    adminLogin.body?.tenant === null,
    `tenant=${JSON.stringify(adminLogin.body?.tenant)}`,
  );

  /* Not every seeded business user has a phone on file, so drive the
   * regression checks off the roles that actually have one. */
  const { rows: businessRows } = await pool.query(
    `SELECT phone, role
       FROM users
      WHERE "tenantId" IS NOT NULL
        AND role <> 'admin'
        AND "isActive" IS NOT FALSE
        AND phone ~ '^[0-9]{10}$'
      ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END
      LIMIT 1`,
  );

  if (businessRows.length) {
    const businessUser = businessRows[0];
    const businessLogin = await login(businessUser.phone);

    check(
      `business user (${businessUser.role}) still logs in (no regression)`,
      businessLogin.status === 200 && Boolean(businessLogin.body?.token),
      `status=${businessLogin.status} ${JSON.stringify(businessLogin.body).slice(0, 120)}`,
    );

    check(
      "business user is routed to /business",
      businessLogin.body?.redirect === "/business",
      `redirect=${businessLogin.body?.redirect}`,
    );

    check(
      "business user gets their tenant",
      Boolean(businessLogin.body?.tenant?.id),
      `tenant=${businessLogin.body?.tenant?.slug}`,
    );
  } else {
    console.log("SKIP  no business user with a 10-digit phone to test against");
  }

  /* A phone that passes OTP verification but has no account must still
   * be refused - the stub verifies every well-formed phone, so this
   * proves the fix did not turn the gate into an accept-anything. */
  const ghost = await login("7000000000");

  check(
    "OTP-verified phone with no account is still refused",
    ghost.status === 401 && ghost.body?.error === "Invalid credentials",
    `status=${ghost.status} error=${ghost.body?.error}`,
  );

  console.log(`\n${pass}/${pass + fail} checks passed.`);
}

main()
  .catch((error) => {
    console.error("HARNESS ERROR:", error);
    fail++;
  })
  .finally(async () => {
    await pool.end();
    process.exitCode = fail > 0 ? 1 : 0;
  });
